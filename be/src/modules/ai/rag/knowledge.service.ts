import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prisma } from '../../../lib/prisma.js';
import { logger } from '../../../lib/logger.js';
import { getLlmProvider } from '../llm/llm.factory.js';
import { Bm25Index, cosineSimilarity } from './bm25.js';
import { chunkDocument, parseKnowledgeFile, type KnowledgeCategory, type KnowledgeChunkInput } from './chunker.js';

/**
 * Kho tri thức của trợ lý (RAG).
 *
 * NGUỒN SỰ THẬT là các tệp Markdown trong `be/knowledge/` — được review như mã nguồn,
 * đi theo git, lên production cùng lần deploy. Bảng `ai_knowledge_chunks` chỉ là bản chỉ
 * mục: `syncKnowledge()` đọc lại tệp, thêm đoạn mới, xoá đoạn không còn trong tệp. Không
 * nạp nội dung do người dùng soạn vào đây — kho tri thức là thứ trợ lý TIN, nên chỉ chứa
 * thứ đã qua tay người duyệt.
 */

// src/modules/ai/rag và dist/modules/ai/rag cùng độ sâu, nên đường dẫn này đúng cả hai.
const KNOWLEDGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../knowledge');

export interface KnowledgeHit {
  /** Nhãn trích dẫn trong lượt hỏi, vd K1. */
  ref: string;
  docId: string;
  docTitle: string;
  heading: string;
  category: KnowledgeCategory;
  route: string | null;
  content: string;
  score: number;
}

interface IndexedChunk {
  docId: string;
  docTitle: string;
  heading: string;
  category: KnowledgeCategory;
  route: string | null;
  content: string;
  embedding: number[] | null;
}

let index: { chunks: IndexedChunk[]; bm25: Bm25Index } | null = null;

async function walk(dir: string, prefix = ''): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...(await walk(path.join(dir, entry.name), rel)));
    else if (entry.name.endsWith('.md') && entry.name.toLowerCase() !== 'readme.md') files.push(rel);
  }
  return files;
}

/** Đọc và tách mọi tệp trong be/knowledge. */
export async function loadKnowledgeChunks(dir = KNOWLEDGE_DIR): Promise<KnowledgeChunkInput[]> {
  const files = await walk(dir);
  const chunks: KnowledgeChunkInput[] = [];
  for (const file of files.sort()) {
    const raw = await readFile(path.join(dir, file), 'utf8');
    chunks.push(...chunkDocument(parseKnowledgeFile(file, raw)));
  }
  return chunks;
}

/**
 * Đồng bộ bảng chỉ mục với tệp. Chạy lúc khởi động (không chặn việc mở cổng) và bằng
 * lệnh `pnpm --filter @enghabit/be db:ai-index`.
 */
export async function syncKnowledge(): Promise<{ added: number; removed: number; embedded: number; total: number }> {
  const chunks = await loadKnowledgeChunks();
  const existing = await prisma.aiKnowledgeChunk.findMany({ select: { id: true, docId: true, contentHash: true } });

  const wanted = new Set(chunks.map((c) => `${c.docId}:${c.contentHash}`));
  const have = new Set(existing.map((c) => `${c.docId}:${c.contentHash}`));

  const stale = existing.filter((c) => !wanted.has(`${c.docId}:${c.contentHash}`)).map((c) => c.id);
  const fresh = chunks.filter((c) => !have.has(`${c.docId}:${c.contentHash}`));

  if (stale.length) await prisma.aiKnowledgeChunk.deleteMany({ where: { id: { in: stale } } });
  if (fresh.length) await prisma.aiKnowledgeChunk.createMany({ data: fresh, skipDuplicates: true });

  // Cập nhật metadata (tiêu đề, route) của đoạn không đổi nội dung nhưng tài liệu đổi phần đầu.
  for (const chunk of chunks) {
    if (have.has(`${chunk.docId}:${chunk.contentHash}`)) {
      await prisma.aiKnowledgeChunk.updateMany({
        where: { docId: chunk.docId, contentHash: chunk.contentHash, OR: [{ route: { not: chunk.route } }, { category: { not: chunk.category } }] },
        data: { route: chunk.route, category: chunk.category, docTitle: chunk.docTitle },
      });
    }
  }

  const embedded = await embedMissing();
  index = null;
  return { added: fresh.length, removed: stale.length, embedded, total: chunks.length };
}

/** Tính embedding cho đoạn chưa có (hoặc tính bằng mô hình khác). Lỗi thì bỏ qua: BM25 vẫn chạy. */
async function embedMissing(): Promise<number> {
  const provider = getLlmProvider();
  if (!provider?.embeddingModel) return 0;

  const todo = await prisma.aiKnowledgeChunk.findMany({
    // embedding và embedding_model luôn ghi cùng nhau, nên chỉ cần xét cột tên mô hình.
    where: { OR: [{ embeddingModel: null }, { embeddingModel: { not: provider.embeddingModel } }] },
    select: { id: true, content: true },
  });

  let done = 0;
  for (let i = 0; i < todo.length; i += 16) {
    const batch = todo.slice(i, i + 16);
    try {
      const vectors = await provider.embed(
        batch.map((c) => c.content),
        AbortSignal.timeout(120_000),
      );
      await prisma.$transaction(
        batch.map((c, j) =>
          prisma.aiKnowledgeChunk.update({
            where: { id: c.id },
            data: { embedding: vectors[j], embeddingModel: provider.embeddingModel },
          }),
        ),
      );
      done += batch.length;
    } catch (error) {
      logger.warn({ err: (error as Error).message }, '[ai] Không tính được embedding — tìm tài liệu chỉ bằng BM25');
      break;
    }
  }
  return done;
}

async function getIndex(): Promise<NonNullable<typeof index>> {
  if (index) return index;
  const provider = getLlmProvider();
  const rows = await prisma.aiKnowledgeChunk.findMany({ orderBy: { id: 'asc' } });
  const chunks: IndexedChunk[] = rows.map((row) => ({
    docId: row.docId,
    docTitle: row.docTitle,
    heading: row.heading,
    category: row.category as KnowledgeCategory,
    route: row.route,
    content: row.content,
    embedding:
      Array.isArray(row.embedding) && row.embeddingModel === provider?.embeddingModel
        ? (row.embedding as number[])
        : null,
  }));
  index = { chunks, bm25: new Bm25Index(chunks.map((c) => c.content)) };
  return index;
}

/** Ngưỡng tối thiểu — dưới mức này coi như không có tài liệu liên quan, KHÔNG nhồi vào ngữ cảnh. */
const MIN_BM25 = 4;
const RELATIVE_CUTOFF = 0.55;
/** Tối thiểu bao nhiêu phần từ mang nội dung của câu hỏi phải có trong đoạn. */
const MIN_COVERAGE = 0.5;
const MIN_COSINE = 0.5;
const RRF_K = 60;

export interface SearchOptions {
  limit?: number;
  preferCategories?: KnowledgeCategory[];
  signal?: AbortSignal;
}

/**
 * Tìm đoạn liên quan: BM25 + (nếu có) embedding, gộp bằng Reciprocal Rank Fusion. Không
 * có đoạn nào vượt ngưỡng thì trả rỗng — nhồi tài liệu không liên quan làm mô hình nhỏ
 * trả lời lạc đề, tệ hơn là không có tài liệu nào.
 */
export async function searchKnowledge(query: string, options: SearchOptions = {}): Promise<KnowledgeHit[]> {
  const limit = options.limit ?? 4;
  const { chunks, bm25 } = await getIndex();
  if (!chunks.length || !query.trim()) return [];

  const fused = new Map<number, number>();
  const qualified = new Set<number>();

  const lexical = bm25.search(query, 20);
  // Ngưỡng tương đối: đoạn chỉ trùng vài chữ chung chung ("hôm nay", "làm") với câu hỏi
  // điểm thấp hơn hẳn đoạn đúng chủ đề — giữ lại thì mô hình bị kéo lạc đề.
  const lexicalCutoff = Math.max(MIN_BM25, (lexical[0]?.score ?? 0) * RELATIVE_CUTOFF);
  lexical.forEach((hit, rank) => {
    fused.set(hit.index, (fused.get(hit.index) ?? 0) + 1 / (RRF_K + rank));
    if (hit.score >= lexicalCutoff && bm25.coverage(query, hit.index) >= MIN_COVERAGE) qualified.add(hit.index);
  });

  const provider = getLlmProvider();
  if (provider?.embeddingModel && chunks.some((c) => c.embedding)) {
    try {
      const [vector = []] = await provider.embed([query], options.signal ?? AbortSignal.timeout(20_000));
      chunks
        .map((c, i) => ({ i, score: c.embedding ? cosineSimilarity(vector, c.embedding) : 0 }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 20)
        .forEach((hit, rank) => {
          fused.set(hit.i, (fused.get(hit.i) ?? 0) + 1 / (RRF_K + rank));
          if (hit.score >= MIN_COSINE) qualified.add(hit.i);
        });
    } catch (error) {
      logger.warn({ err: (error as Error).message }, '[ai] Embedding truy vấn lỗi — chỉ dùng BM25');
    }
  }

  const prefer = new Set(options.preferCategories ?? []);
  return [...fused.entries()]
    .filter(([i]) => qualified.has(i))
    .flatMap(([i, score]) => {
      const chunk = chunks[i];
      return chunk ? [{ chunk, score: prefer.has(chunk.category) ? score * 1.25 : score }] : [];
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ chunk, score }, rank) => ({
      ref: `K${rank + 1}`,
      docId: chunk.docId,
      docTitle: chunk.docTitle,
      heading: chunk.heading,
      category: chunk.category,
      route: chunk.route,
      content: chunk.content,
      score: Number(score.toFixed(4)),
    }));
}

/** Xoá chỉ mục trong bộ nhớ — test dùng. */
export function resetKnowledgeIndex(): void {
  index = null;
}

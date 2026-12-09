import crypto from 'node:crypto';

/**
 * Tách tài liệu Markdown của kho tri thức thành đoạn để tìm kiếm.
 *
 * Tách theo tiêu đề `##`/`###` trước — một mục hướng dẫn là một đơn vị nghĩa, cắt ngang
 * giữa các bước thì mô hình nhận được bước 3 mà không có bước 1. Mục nào dài quá mới
 * cắt tiếp theo đoạn văn.
 */

export const KNOWLEDGE_CATEGORIES = ['SYSTEM_GUIDE', 'FAQ', 'GRAMMAR', 'VOCABULARY', 'LEARNING_METHOD'] as const;
export type KnowledgeCategory = (typeof KNOWLEDGE_CATEGORIES)[number];

export interface KnowledgeDoc {
  docId: string;
  title: string;
  category: KnowledgeCategory;
  route: string | null;
  body: string;
}

export interface KnowledgeChunkInput {
  docId: string;
  docTitle: string;
  category: KnowledgeCategory;
  route: string | null;
  heading: string;
  content: string;
  contentHash: string;
}

const MAX_CHUNK_CHARS = 1_200;

/** Đọc phần đầu `---` (title, category, route). Thiếu trường bắt buộc thì ném lỗi rõ ràng. */
export function parseKnowledgeFile(docId: string, raw: string): KnowledgeDoc {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(raw);
  if (!match) throw new Error(`Tài liệu ${docId} thiếu phần đầu --- title/category ---`);

  const meta: Record<string, string> = {};
  const [, header = '', body = ''] = match;
  for (const line of header.split(/\r?\n/)) {
    const index = line.indexOf(':');
    if (index > 0) meta[line.slice(0, index).trim()] = line.slice(index + 1).trim();
  }

  const category = meta.category as KnowledgeCategory;
  if (!meta.title) throw new Error(`Tài liệu ${docId} thiếu title`);
  if (!KNOWLEDGE_CATEGORIES.includes(category)) throw new Error(`Tài liệu ${docId} có category lạ: ${meta.category}`);

  return { docId, title: meta.title, category, route: meta.route || null, body: body.trim() };
}

export function chunkDocument(doc: KnowledgeDoc): KnowledgeChunkInput[] {
  const sections: Array<{ heading: string; text: string }> = [];
  let heading = doc.title;
  let buffer: string[] = [];

  const flush = (): void => {
    const text = buffer.join('\n').trim();
    if (text) sections.push({ heading, text });
    buffer = [];
  };

  for (const line of doc.body.split(/\r?\n/)) {
    const h = /^(#{1,3})\s+(.+)$/.exec(line);
    if (h?.[2]) {
      flush();
      heading = h[2].trim();
      continue;
    }
    buffer.push(line);
  }
  flush();

  const chunks: KnowledgeChunkInput[] = [];
  for (const section of sections) {
    for (const piece of splitLong(section.text)) {
      // Tiêu đề tài liệu + tiêu đề mục đi kèm nội dung: đoạn "Bấm nút Tạo" đứng riêng
      // không cho biết đang tạo cái gì.
      const content = `${doc.title} › ${section.heading}\n${piece}`;
      chunks.push({
        docId: doc.docId,
        docTitle: doc.title,
        category: doc.category,
        route: doc.route,
        heading: section.heading.slice(0, 200),
        content,
        contentHash: crypto.createHash('sha256').update(content).digest('hex'),
      });
    }
  }
  return dedupe(chunks);
}

function splitLong(text: string): string[] {
  if (text.length <= MAX_CHUNK_CHARS) return [text];
  // Đoạn văn liền một khối không có dòng trống vẫn phải cắt — tách tiếp theo câu, câu
  // dài bất thường thì cắt cứng. Không thì một đoạn dài nuốt cả ngân sách ngữ cảnh.
  const units = text.split(/\n\s*\n/).flatMap((paragraph) =>
    paragraph.length <= MAX_CHUNK_CHARS
      ? [paragraph]
      : paragraph.split(/(?<=[.!?])\s+/).flatMap((sentence) => hardCut(sentence)),
  );
  const parts: string[] = [];
  let current = '';
  for (const unit of units) {
    if (current && current.length + unit.length + 2 > MAX_CHUNK_CHARS) {
      parts.push(current);
      current = '';
    }
    current = current ? `${current}\n\n${unit}` : unit;
  }
  if (current) parts.push(current);
  return parts;
}

function hardCut(text: string): string[] {
  const pieces: string[] = [];
  for (let i = 0; i < text.length; i += MAX_CHUNK_CHARS) pieces.push(text.slice(i, i + MAX_CHUNK_CHARS));
  return pieces;
}

/** Hai mục trùng nội dung trong cùng tài liệu chỉ giữ một — khoá unique (doc_id, content_hash). */
function dedupe(chunks: KnowledgeChunkInput[]): KnowledgeChunkInput[] {
  const seen = new Set<string>();
  return chunks.filter((c) => (seen.has(c.contentHash) ? false : (seen.add(c.contentHash), true)));
}

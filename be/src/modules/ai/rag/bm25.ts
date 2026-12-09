import { contentTerms, termsWithBigrams } from '../agent/text-normalize.js';

/**
 * BM25 — tìm kiếm theo từ khoá, chạy hoàn toàn trong bộ nhớ.
 *
 * Kho tri thức chỉ vài trăm đoạn nên không cần máy tìm kiếm riêng. BM25 là nền luôn có:
 * chạy được cả khi chưa cấu hình mô hình embedding, và bắt tốt tên riêng ("Theme
 * Studio", "SM-2") — thứ embedding hay làm mờ đi.
 */

const K1 = 1.4;
const B = 0.75;

export interface Bm25Hit {
  index: number;
  score: number;
}

export class Bm25Index {
  private readonly docs: Array<Map<string, number>>;
  private readonly lengths: number[];
  private readonly docFreq = new Map<string, number>();
  private readonly avgLength: number;

  constructor(texts: string[]) {
    this.docs = texts.map((text) => {
      const freq = new Map<string, number>();
      for (const term of termsWithBigrams(text)) freq.set(term, (freq.get(term) ?? 0) + 1);
      return freq;
    });
    this.lengths = this.docs.map((freq) => [...freq.values()].reduce((a, b) => a + b, 0));
    this.avgLength = this.lengths.reduce((a, b) => a + b, 0) / Math.max(1, this.lengths.length);
    for (const freq of this.docs) {
      for (const term of freq.keys()) this.docFreq.set(term, (this.docFreq.get(term) ?? 0) + 1);
    }
  }

  search(query: string, limit: number): Bm25Hit[] {
    const terms = [...new Set(termsWithBigrams(query))];
    const n = this.docs.length;
    const hits: Bm25Hit[] = [];

    this.docs.forEach((freq, index) => {
      let score = 0;
      for (const term of terms) {
        const tf = freq.get(term);
        if (!tf) continue;
        const df = this.docFreq.get(term) ?? 0;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        // Cặp từ mang nghĩa rõ hơn từ đơn — nhân đôi để "on tap" thắng một đoạn chỉ có "on".
        const weight = term.includes('_') ? 2 : 1;
        const length = this.lengths[index] ?? this.avgLength;
        score += weight * idf * ((tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * length) / this.avgLength)));
      }
      if (score > 0) hits.push({ index, score });
    });

    return hits.sort((a, b) => b.score - a.score).slice(0, limit);
  }

  /**
   * Tỷ lệ từ mang nội dung của câu hỏi có mặt trong đoạn. Câu hỏi chỉ toàn từ chức năng
   * ("hôm nay thì sao") cho 0 — không có gì để khớp thì không nên trả tài liệu nào.
   */
  coverage(query: string, index: number): number {
    const terms = contentTerms(query);
    const doc = this.docs[index];
    if (!terms.length || !doc) return 0;
    return terms.filter((t) => doc.has(t)).length / terms.length;
  }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  return normA && normB ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
}

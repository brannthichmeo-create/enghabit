import { describe, expect, it } from 'vitest';
import { Bm25Index, cosineSimilarity } from './bm25.js';
import { chunkDocument, parseKnowledgeFile } from './chunker.js';

const DOC = `---
title: Thư viện bộ thẻ
category: SYSTEM_GUIDE
route: /library
---

Giới thiệu chung.

## Tạo bộ thẻ riêng

Bấm Tạo bộ thẻ, nhập tên rồi thêm thẻ.

## Chia sẻ bộ thẻ

Chuyển bộ sang công khai để người khác tìm thấy.
`;

describe('tách tài liệu', () => {
  it('đọc phần đầu và tách theo tiêu đề, giữ metadata', () => {
    const chunks = chunkDocument(parseKnowledgeFile('he-thong/thu-vien.md', DOC));
    expect(chunks.map((c) => c.heading)).toEqual(['Thư viện bộ thẻ', 'Tạo bộ thẻ riêng', 'Chia sẻ bộ thẻ']);
    expect(chunks.every((c) => c.route === '/library' && c.category === 'SYSTEM_GUIDE')).toBe(true);
    // Nội dung mang theo tên tài liệu và tiêu đề để đoạn đứng riêng vẫn hiểu được.
    expect(chunks[1]?.content).toContain('Thư viện bộ thẻ › Tạo bộ thẻ riêng');
  });

  it('cùng nội dung thì cùng mã băm — đồng bộ lại không tạo dòng trùng', () => {
    const a = chunkDocument(parseKnowledgeFile('x.md', DOC));
    const b = chunkDocument(parseKnowledgeFile('x.md', DOC));
    expect(a.map((c) => c.contentHash)).toEqual(b.map((c) => c.contentHash));
    expect(new Set(a.map((c) => c.contentHash)).size).toBe(a.length);
  });

  it('từ chối tài liệu thiếu phần đầu hoặc sai category', () => {
    expect(() => parseKnowledgeFile('a.md', '# Không có frontmatter')).toThrow();
    expect(() => parseKnowledgeFile('a.md', '---\ntitle: A\ncategory: LẠ\n---\nnội dung')).toThrow(/category/);
  });

  it('cắt đoạn quá dài', () => {
    const long = `---\ntitle: Dài\ncategory: FAQ\n---\n## Mục\n\n${'Một câu khá dài để lấp đầy đoạn. '.repeat(120)}`;
    const chunks = chunkDocument(parseKnowledgeFile('dai.md', long));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.content.length <= 1_400)).toBe(true);
  });
});

describe('BM25', () => {
  const index = new Bm25Index([
    'Tạo bộ thẻ riêng: bấm Tạo bộ thẻ trong Thư viện',
    'Chuỗi ngày học bị đứt khi một ngày không có hoạt động học',
    'Thì hiện tại hoàn thành diễn tả hành động kéo dài tới hiện tại',
  ]);

  it('xếp đoạn đúng chủ đề lên đầu, kể cả khi gõ không dấu', () => {
    expect(index.search('tao bo the moi', 3)[0]?.index).toBe(0);
    expect(index.search('vì sao chuỗi ngày bị đứt', 3)[0]?.index).toBe(1);
  });

  it('câu hỏi toàn từ chức năng có độ phủ 0', () => {
    expect(index.coverage('hôm nay thì sao', 1)).toBe(0);
    expect(index.coverage('chuỗi ngày bị đứt', 1)).toBe(1);
  });

  it('cosine', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosineSimilarity([], [])).toBe(0);
  });
});

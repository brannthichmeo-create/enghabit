import { describe, expect, it } from 'vitest';
import { AiRateLimiter } from './ai.rate-limit.js';

describe('giới hạn tần suất hỏi trợ lý', () => {
  it('mỗi người chỉ một câu đang chạy', () => {
    const limiter = new AiRateLimiter(10, 100);
    const release = limiter.acquire(1);
    expect(() => limiter.acquire(1)).toThrow(/đang trả lời/);
    // Người khác không bị ảnh hưởng.
    expect(() => limiter.acquire(2)).not.toThrow();
    release();
    release(); // gọi hai lần không sao
    expect(() => limiter.acquire(1)).not.toThrow();
  });

  it('chặn khi vượt trần mỗi phút, mở lại sau một phút', () => {
    let now = Date.UTC(2026, 11, 4, 8, 0, 0);
    const limiter = new AiRateLimiter(2, 100, () => now);
    limiter.acquire(1)();
    limiter.acquire(1)();
    expect(() => limiter.acquire(1)).toThrow(/hỏi hơi nhanh/);
    now += 61_000;
    expect(() => limiter.acquire(1)).not.toThrow();
  });

  it('chặn khi vượt trần mỗi ngày, ngày mới đếm lại', () => {
    let now = Date.UTC(2026, 11, 4, 8, 0, 0);
    const limiter = new AiRateLimiter(100, 2, () => now);
    limiter.acquire(1)();
    limiter.acquire(1)();
    expect(() => limiter.acquire(1)).toThrow(/đủ 2 câu/);
    now += 24 * 3_600_000;
    expect(() => limiter.acquire(1)).not.toThrow();
  });
});

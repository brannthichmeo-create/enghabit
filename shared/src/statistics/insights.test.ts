import { describe, expect, it } from 'vitest';
import { BEST_HOUR_MIN_ACTIVITIES, bestHourOf, localHourOf, percentChange } from './insights.js';

describe('localHourOf', () => {
  it('đổi giờ UTC sang giờ địa phương', () => {
    // 13:30 UTC = 20:30 ở Việt Nam (UTC+7)
    expect(localHourOf(new Date('2026-12-10T13:30:00Z'), 'Asia/Ho_Chi_Minh')).toBe(20);
  });

  it('nửa đêm là 0, không phải 24', () => {
    expect(localHourOf(new Date('2026-12-10T17:00:00Z'), 'Asia/Ho_Chi_Minh')).toBe(0);
  });
});

describe('bestHourOf', () => {
  const empty = (): number[] => Array.from({ length: 24 }, () => 0);

  it('chưa đủ dữ liệu thì không kết luận', () => {
    const counts = empty();
    counts[20] = BEST_HOUR_MIN_ACTIVITIES - 1;
    expect(bestHourOf(counts)).toBeNull();
  });

  it('chọn giờ nhiều hoạt động nhất', () => {
    const counts = empty();
    counts[7] = 4;
    counts[21] = 9;
    expect(bestHourOf(counts)).toBe(21);
  });

  it('hoà thì lấy giờ sớm hơn', () => {
    const counts = empty();
    counts[8] = 6;
    counts[20] = 6;
    expect(bestHourOf(counts)).toBe(8);
  });
});

describe('percentChange', () => {
  it('tính phần trăm tăng giảm', () => {
    expect(percentChange(12, 10)).toBe(20);
    expect(percentChange(5, 10)).toBe(-50);
  });

  it('kỳ trước bằng 0 thì không có phần trăm', () => {
    expect(percentChange(5, 0)).toBeNull();
  });
});

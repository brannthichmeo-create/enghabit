import { describe, expect, it } from 'vitest';
import { endOfMonth, startOfLocalDayUtc } from '../date/local-date.js';
import { resolveLeaderboardPeriod } from './leaderboard-period.js';

describe('resolveLeaderboardPeriod', () => {
  const today = '2026-12-10'; // thứ Năm

  it('mặc định là tuần/tháng hiện tại', () => {
    expect(resolveLeaderboardPeriod('week', undefined, today)).toEqual({
      from: '2026-12-07',
      to: '2026-12-13',
      isCurrent: true,
    });
    expect(resolveLeaderboardPeriod('month', undefined, today)).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
      isCurrent: true,
    });
  });

  it('kỳ đã qua là kỳ đã chốt', () => {
    expect(resolveLeaderboardPeriod('month', '2026-02-14', today)).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
      isCurrent: false,
    });
    expect(resolveLeaderboardPeriod('week', '2026-12-06', today)).toEqual({
      from: '2026-11-30',
      to: '2026-12-06',
      isCurrent: false,
    });
  });

  it('ngày ở tương lai quy về kỳ hiện tại', () => {
    expect(resolveLeaderboardPeriod('month', '2027-03-01', today).from).toBe('2026-12-01');
  });
});

describe('endOfMonth', () => {
  it('xử lý năm nhuận', () => {
    expect(endOfMonth('2028-02-03')).toBe('2028-02-29');
    expect(endOfMonth('2026-12-31')).toBe('2026-12-31');
  });
});

describe('startOfLocalDayUtc', () => {
  it('nửa đêm Hà Nội là 17:00 UTC hôm trước', () => {
    expect(startOfLocalDayUtc('2027-01-01', 'Asia/Ho_Chi_Minh').toISOString()).toBe('2026-12-31T17:00:00.000Z');
  });

  it('chịu được ngày đổi giờ', () => {
    // New York chuyển sang giờ mùa hè ngày 08/03/2026 (UTC-4).
    expect(startOfLocalDayUtc('2026-03-09', 'America/New_York').toISOString()).toBe('2026-03-09T04:00:00.000Z');
    expect(startOfLocalDayUtc('2026-03-08', 'America/New_York').toISOString()).toBe('2026-03-08T05:00:00.000Z');
  });
});

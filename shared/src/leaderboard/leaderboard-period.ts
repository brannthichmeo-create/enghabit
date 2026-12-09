import { addDays, endOfMonth, startOfMonth, startOfWeek, type LocalDate } from '../date/local-date.js';

/**
 * Kỳ xếp hạng: một tuần (thứ Hai – Chủ nhật) hoặc một tháng dương lịch.
 *
 * Kỳ đã qua là kỳ ĐÃ CHỐT SỐ: điểm chỉ đếm `ActivityLog` có `local_date` nằm trong
 * [from, to], mà không ai ghi được hoạt động vào một ngày đã qua — nên con số tự đứng
 * yên khi kỳ khép lại, không cần bảng lưu kết quả riêng (xem CLAUDE.md > Data model).
 */
export interface LeaderboardPeriodRange {
  from: LocalDate;
  to: LocalDate;
  /** Kỳ chứa hôm nay — còn đang tính điểm. */
  isCurrent: boolean;
}

/**
 * Kỳ chứa `anchor`. Thiếu `anchor` hoặc `anchor` ở tương lai thì lấy kỳ hiện tại:
 * kỳ chưa bắt đầu thì không có gì để xếp hạng.
 */
export function resolveLeaderboardPeriod(
  range: 'week' | 'month',
  anchor: LocalDate | undefined,
  today: LocalDate,
): LeaderboardPeriodRange {
  const date = !anchor || anchor > today ? today : anchor;
  const from = range === 'week' ? startOfWeek(date) : startOfMonth(date);
  const to = range === 'week' ? addDays(from, 6) : endOfMonth(date);
  return { from, to, isCurrent: to >= today };
}

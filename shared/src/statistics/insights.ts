/**
 * Phép tính thuần cho khối "Chỉ số học tập" ở trang Tổng quan — dùng chung be / fe.
 *
 * BE gọi để tính chính thức; FE gọi lại `percentChange` để vẽ mũi tên. Đặt ở đây để hai
 * phía không tự viết hai công thức "tăng bao nhiêu phần trăm" lệch nhau.
 */

/** Số hoạt động tối thiểu trong khoảng xét thì mới đủ tin để chỉ ra "giờ học hay nhất". */
export const BEST_HOUR_MIN_ACTIVITIES = 10;

/** Số ngày lùi lại để tìm khung giờ học hay nhất. */
export const BEST_HOUR_LOOKBACK_DAYS = 30;

/**
 * Giờ (0–23) theo múi giờ `timeZone` của một thời điểm UTC.
 *
 * Đổi múi giờ trong code chứ không trong SQL — đúng quy ước của dự án (CLAUDE.md > Quy
 * ước thời gian). `hourCycle: 'h23'` để nửa đêm là 0 chứ không phải 24.
 */
export function localHourOf(instant: Date, timeZone: string): number {
  const hour = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(instant);
  return Number(hour) % 24;
}

/**
 * Giờ có nhiều hoạt động nhất, hoặc `null` khi chưa đủ dữ liệu để nói.
 *
 * Hoà nhau thì lấy giờ SỚM hơn — kết quả ổn định giữa các lần gọi. Dưới
 * `BEST_HOUR_MIN_ACTIVITIES` thì không kết luận: ba lần học lúc 23 giờ chưa phải thói quen.
 */
export function bestHourOf(counts: readonly number[]): number | null {
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (total < BEST_HOUR_MIN_ACTIVITIES) return null;
  let best = 0;
  for (let hour = 1; hour < counts.length; hour += 1) {
    if ((counts[hour] ?? 0) > (counts[best] ?? 0)) best = hour;
  }
  return best;
}

/**
 * Tăng/giảm bao nhiêu phần trăm so với kỳ trước, làm tròn.
 *
 * Kỳ trước bằng 0 thì "tăng bao nhiêu %" không có nghĩa (chia cho 0) — trả `null` để giao
 * diện nói bằng lời thay vì in "+∞%".
 */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

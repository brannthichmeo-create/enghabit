import { z } from 'zod';
import { localDateSchema } from './common.schema.js';
import type { LocalDate } from '../date/local-date.js';

/**
 * Bảng xếp hạng người học.
 *
 * Hai cách xếp hạng, chọn qua `metric`:
 *  - `xp`         điểm học tập — cùng công thức với cấp độ (`shared/level`). Không dựng
 *                 thang điểm riêng cho bảng xếp hạng: hai cách tính điểm song song là
 *                 hai chỗ để lệch nhau, và người dùng sẽ thấy "cấp của tôi nói một đằng,
 *                 thứ hạng nói một nẻo".
 *  - `activities` tổng số lượt hoạt động — cho người chăm chỉ làm nhiều việc nhỏ (ôn
 *                 flashcard, check-in) một chỗ để so tài, vì XP thiên vị hoạt động nặng
 *                 điểm (một bài kiểm tra = 20 XP = năm lượt ôn thẻ).
 *
 * Cả hai cách đều xem được theo tuần, tháng hoặc toàn thời gian — `metric` và `range`
 * là hai trục độc lập, không phải bốn bảng cố định.
 *
 * Tuần và tháng chọn được kỳ cũ qua `date`. Kỳ đã qua là kỳ ĐÃ CHỐT SỐ — xem
 * `resolveLeaderboardPeriod` (shared/leaderboard).
 */

export const leaderboardQuerySchema = z.object({
  /**
   * Khoảng thời gian tính điểm:
   * - `week` / `month`: theo `local_date` của tuần / tháng này
   * - `all`: tổng từ trước tới nay, khớp với "Tổng điểm" ở trang cá nhân
   */
  range: z.enum(['week', 'month', 'all']).default('week'),
  /**
   * Một ngày bất kỳ trong tuần/tháng muốn xem; bỏ trống = kỳ hiện tại. Gửi NGÀY chứ
   * không gửi "lùi N kỳ": số lùi đổi nghĩa ngay khi sang kỳ mới, ngày thì không.
   * Bỏ qua với `range = all`.
   */
  date: localDateSchema.optional(),
  /** Xếp theo điểm học tập (XP) hay theo tổng số lượt hoạt động. */
  metric: z.enum(['xp', 'activities']).default('xp'),
  /** Chỉ xếp hạng mọi người hoặc riêng bạn bè ACCEPTED. */
  scope: z.enum(['all', 'friends']).default('all'),
  /** Số người hiển thị trong bảng. */
  limit: z.coerce.number().int().min(3).max(50).default(20),
});
export type LeaderboardQueryInput = z.infer<typeof leaderboardQuerySchema>;
export type LeaderboardMetric = LeaderboardQueryInput['metric'];

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  publicId: string | null;
  name: string;
  /** XP kiếm được TRONG khoảng đang xem. */
  xp: number;
  /**
   * Cấp độ của người đó, tính từ TOÀN BỘ lịch sử học.
   *
   * Cố ý không suy ra từ `xp` ở trên: với bảng tuần hay tháng, `xp` chỉ là điểm kiếm
   * được trong khoảng đó, quy ra cấp độ sẽ cho một con số không ai nhận ra là của mình.
   */
  level: number;
  /** Số hoạt động TRONG khoảng đang xem. */
  activities: number;
  /** Chuỗi ngày hiện tại, hiển thị kèm cho có ngữ cảnh. */
  currentStreak: number;
  /** Dòng này có phải chính người đang xem không — FE dùng để tô sáng. */
  isMe: boolean;
  avatarDataUrl: string | null;
  /**
   * Khung viền đang dùng — URL ảnh DƯỚI GỐC API, tầng api của frontend tự ghép như ảnh
   * vật phẩm. `null` = khung mặc định (viền trắng), vẽ bằng CSS chứ không phải ảnh.
   *
   * Cũng là `null` khi quản trị viên tắt Cửa hàng: tắt là đảo ngược được, khung vẫn nằm
   * trong kho của người dùng và hiện lại khi bật (xem shop.frame.ts).
   */
  avatarFrameUrl: string | null;
}

/** Kỳ đang xem của bảng tuần/tháng. */
export interface LeaderboardPeriod {
  from: LocalDate;
  to: LocalDate;
  /** Kỳ chứa hôm nay, còn đang tính điểm. `false` = đã chốt số. */
  isCurrent: boolean;
  /**
   * Thời điểm (ISO, UTC) kỳ khép lại: 00:00 ngày sau `to` theo timezone người xem.
   * Kỳ hiện tại dùng để đếm ngược, kỳ đã qua dùng để ghi "đã chốt lúc".
   */
  closesAt: string;
  /** Ngày hoạt động sớm nhất của hệ thống — FE khoá nút "kỳ trước" khi đã lùi tới đó. */
  earliestDate: LocalDate | null;
}

export interface LeaderboardResult {
  range: LeaderboardQueryInput['range'];
  metric: LeaderboardMetric;
  /** `null` với bảng toàn thời gian. */
  period: LeaderboardPeriod | null;
  /** Lúc backend tính bảng (ISO) — "Cập nhật lần cuối". */
  generatedAt: string;
  /** Top N theo thứ hạng. */
  entries: LeaderboardEntry[];
  /**
   * Dòng của người đang xem khi họ nằm ngoài top — null nếu đã có trong `entries`.
   * Không có phần này thì người mới vào chỉ thấy một bảng toàn người lạ.
   */
  me: LeaderboardEntry | null;
  /** Tổng số người có điểm trong khoảng, để hiện "hạng X / Y". */
  totalRanked: number;
}

/**
 * Thứ hạng TUẦN NÀY của người đang xem, cho thẻ nhỏ ở trang Tổng quan. Cùng cách xếp với
 * bảng xếp hạng tuần (theo XP, toàn hệ thống) — không phải thang điểm thứ hai.
 *
 * `rank` null: tuần này chưa có hoạt động nên chưa có mặt trong bảng.
 */
export interface MyWeeklyStanding {
  rank: number | null;
  totalRanked: number;
  xp: number;
  /** XP cần thêm để vượt người ngay trên. `null` khi đang đứng đầu hoặc chưa có hạng. */
  xpToNextRank: number | null;
}

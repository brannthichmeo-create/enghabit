import {
  ActivityType,
  UserRole,
  UserStatus,
  addDays,
  resolveLeaderboardPeriod,
  startOfLocalDayUtc,
  todayLocalDate,
  xpFromActivityCounts,
  type LeaderboardEntry,
  type LeaderboardPeriod,
  type LeaderboardQueryInput,
  type LeaderboardResult,
  type LeaderboardMetric,
  type MyWeeklyStanding,
} from '@enghabit/shared';
import { prisma } from '../../lib/prisma.js';
import { fromDbDate, toDbDate } from '../../common/utils/db-date.js';
import { getLevelsFor } from '../statistics/statistics.service.js';
import { getEquippedFrameUrls } from '../shop/shop.frame.js';
import { avatarToDataUrl } from '../auth/avatar-data.js';

/**
 * Bảng xếp hạng người học.
 *
 * Tính TRỰC TIẾP từ `ActivityLog` mỗi lần đọc, không có bảng tổng hợp — cùng nguyên
 * tắc với thống kê (xem CLAUDE.md). Ở quy mô vài trăm user, một lần `groupBy` là đủ
 * nhanh, còn bảng tổng hợp thì phải cập nhật ở mọi chỗ ghi hoạt động và chỉ chờ ngày lệch.
 *
 * Hai tiêu chí xếp hạng, chọn qua `query.metric`:
 *  - XP: dùng đúng `xpFromActivityCounts` của `shared/level` để thứ hạng không bao giờ
 *    mâu thuẫn với cấp độ hiện trên trang cá nhân.
 *  - Số hoạt động: tổng lượt bất kể loại, không quy đổi qua XP — người ôn nhiều
 *    flashcard nhỏ có chỗ so tài với người làm ít bài kiểm tra nặng điểm hơn.
 *
 * MỘT truy vấn `groupBy` tính đủ cả hai con số cho mọi người dùng; `metric` chỉ quyết
 * định thứ tự sắp xếp phía sau, không đổi câu truy vấn.
 *
 * Chỉ xếp hạng tài khoản `USER` đang hoạt động: quản trị viên không đi học, còn tài
 * khoản bị khoá thì không nên tiếp tục chiếm chỗ trong bảng.
 *
 * Bảng tuần/tháng xem được kỳ cũ (`query.date`). Kỳ đã qua tự CHỐT SỐ vì truy vấn chặn
 * cả hai đầu `local_date` — không ai ghi được hoạt động vào ngày đã qua — nên không cần
 * bảng lưu kết quả kỳ: lưu là thêm một nguồn số liệu thứ hai để lệch với `ActivityLog`.
 */

export async function getLeaderboard(
  userId: number,
  timezone: string,
  query: LeaderboardQueryInput,
): Promise<LeaderboardResult> {
  const period = query.range === 'all' ? null : await loadPeriod(query.range, query.date, timezone);
  let scopeUserIds: number[] | undefined;
  if (query.scope === 'friends') {
    const friendships = await prisma.friendship.findMany({
      where: {
        status: 'ACCEPTED',
        OR: [{ requesterId: userId }, { addresseeId: userId }],
      },
      select: { requesterId: true, addresseeId: true },
    });
    scopeUserIds = [...new Set([userId, ...friendships.map((row) => row.requesterId === userId ? row.addresseeId : row.requesterId)])];
  }

  const scored = await scoreUsers(period, query.metric, scopeUserIds);

  const rankedIds = scored.map((item) => item.userId);

  // Cấp độ tính từ TOÀN BỘ lịch sử, không phải từ `xp` của khoảng đang xem — xem ghi
  // chú ở `LeaderboardEntry.level`. Một truy vấn cho cả bảng, không phải mỗi người một lần.
  //
  // Khung viền chỉ hỏi cho những dòng SẼ HIỆN (top `limit` + chính người xem), không cho
  // cả bảng: xếp hạng toàn thời gian có thể có hàng trăm người mà chỉ vài chục dòng lên màn.
  const visibleIds = [...rankedIds.slice(0, query.limit), userId];
  const [profiles, levels, frames] = await Promise.all([
    loadProfiles(rankedIds),
    getLevelsFor(rankedIds),
    getEquippedFrameUrls(visibleIds),
  ]);

  const all: LeaderboardEntry[] = scored.map((item, index) => ({
    rank: index + 1,
    userId: item.userId,
    publicId: profiles.get(item.userId)?.publicId ?? null,
    name: profiles.get(item.userId)?.name ?? '—',
    xp: item.xp,
    level: levels.get(item.userId) ?? 1,
    activities: item.activities,
    currentStreak: profiles.get(item.userId)?.currentStreak ?? 0,
    isMe: item.userId === userId,
    avatarDataUrl: avatarToDataUrl(profiles.get(item.userId)?.avatar),
    avatarFrameUrl: frames.get(item.userId) ?? null,
  }));

  const entries = all.slice(0, query.limit);
  const mine = all.find((entry) => entry.isMe) ?? null;

  return {
    range: query.range,
    metric: query.metric,
    period,
    generatedAt: new Date().toISOString(),
    entries,
    // Đã nằm trong bảng thì không lặp lại ở dưới.
    me: mine && mine.rank > query.limit ? mine : null,
    totalRanked: all.length,
  };
}

/** Tên và chuỗi ngày của những người có mặt trong bảng. */
async function loadProfiles(
  userIds: number[],
): Promise<Map<number, { publicId: string | null; name: string; currentStreak: number; avatar: Parameters<typeof avatarToDataUrl>[0] }>> {
  if (userIds.length === 0) return new Map();

  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, publicId: true, name: true, avatar: true, streak: { select: { currentStreak: true } } },
  });

  return new Map(
    users.map((user) => [user.id, { publicId: user.publicId, name: user.name, currentStreak: user.streak?.currentStreak ?? 0, avatar: user.avatar }]),
  );
}

/** Kỳ tuần/tháng chứa `anchor` (mặc định hôm nay theo giờ người xem). */
async function loadPeriod(
  range: 'week' | 'month',
  anchor: string | undefined,
  timezone: string,
): Promise<LeaderboardPeriod> {
  const { from, to, isCurrent } = resolveLeaderboardPeriod(range, anchor, todayLocalDate(timezone));
  const earliest = await prisma.activityLog.aggregate({ _min: { localDate: true } });
  return {
    from,
    to,
    isCurrent,
    closesAt: startOfLocalDayUtc(addDays(to, 1), timezone).toISOString(),
    earliestDate: earliest._min.localDate ? fromDbDate(earliest._min.localDate) : null,
  };
}

interface ScoredUser {
  userId: number;
  xp: number;
  activities: number;
}

/**
 * Điểm và thứ tự của mọi người học trong một kỳ — phần lõi của bảng xếp hạng, dùng chung
 * cho cả bảng đầy đủ lẫn thẻ "Hạng tuần này" ở trang Tổng quan, để hai nơi không bao giờ
 * xếp một người ở hai hạng khác nhau.
 */
async function scoreUsers(
  period: Pick<LeaderboardPeriod, 'from' | 'to'> | null,
  metric: LeaderboardMetric,
  scopeUserIds?: number[],
): Promise<ScoredUser[]> {
  const rows = await prisma.activityLog.groupBy({
    by: ['userId', 'type'],
    where: {
      ...(period && { localDate: { gte: toDbDate(period.from), lte: toDbDate(period.to) } }),
      user: { role: UserRole.USER, status: UserStatus.ACTIVE },
      ...(scopeUserIds ? { userId: { in: scopeUserIds } } : {}),
    },
    _count: { _all: true },
  });

  // Gom số lượt theo từng user rồi quy ra XP.
  const byUser = new Map<number, Partial<Record<ActivityType, number>>>();
  for (const row of rows) {
    const counts = byUser.get(row.userId) ?? {};
    counts[row.type] = row._count._all;
    byUser.set(row.userId, counts);
  }

  if (scopeUserIds) {
    const scopedUsers = await prisma.user.findMany({
      where: { id: { in: scopeUserIds }, role: UserRole.USER, status: UserStatus.ACTIVE },
      select: { id: true },
    });
    for (const user of scopedUsers) {
      if (!byUser.has(user.id)) byUser.set(user.id, {});
    }
  }

  const scored = [...byUser.entries()].map(([id, counts]) => ({
    userId: id,
    xp: xpFromActivityCounts(counts),
    activities: Object.values(counts).reduce((sum, n) => sum + (n ?? 0), 0),
  }));

  /*
    Sắp xếp theo đúng tiêu chí đã chọn, tiêu chí còn lại làm chỗ chia hoà — mỗi hướng
    hoà theo cách nói lên nỗ lực nhiều hơn:
      - xếp theo XP: hoà thì ai ÍT hoạt động hơn đứng trên (cùng điểm mà làm ít lượt
        hơn nghĩa là chọn việc nặng hơn).
      - xếp theo hoạt động: hoà thì ai NHIỀU XP hơn đứng trên (cùng số lượt mà điểm
        cao hơn nghĩa là làm nhiều việc nặng hơn trong số đó).
    Cuối cùng luôn chốt bằng userId để thứ tự ổn định giữa các lần gọi — không có mốc
    này, hai người hoà nhau tuyệt đối sẽ nhảy chỗ mỗi lần tải lại.
  */
  scored.sort((a, b) => {
    if (metric === 'activities') {
      return b.activities - a.activities || b.xp - a.xp || a.userId - b.userId;
    }
    return b.xp - a.xp || a.activities - b.activities || a.userId - b.userId;
  });

  return scored;
}

/**
 * Hạng TUẦN NÀY của người đang xem, theo XP, toàn hệ thống — đúng bảng mặc định của màn
 * Bảng xếp hạng. Không tải tên, ảnh, khung của ai: thẻ ở trang Tổng quan chỉ cần con số.
 */
export async function getMyWeeklyStanding(userId: number, timezone: string): Promise<MyWeeklyStanding> {
  const { from, to } = resolveLeaderboardPeriod('week', undefined, todayLocalDate(timezone));
  const scored = await scoreUsers({ from, to }, 'xp');
  const index = scored.findIndex((item) => item.userId === userId);
  if (index < 0) return { rank: null, totalRanked: scored.length, xp: 0, xpToNextRank: null };

  const mine = scored[index]!;
  const above = index > 0 ? scored[index - 1]! : null;
  return {
    rank: index + 1,
    totalRanked: scored.length,
    xp: mine.xp,
    // Hoà XP thì người ít hoạt động hơn đứng trên (xem `scoreUsers`), nên phải hơn hẳn 1 XP.
    xpToNextRank: above ? above.xp - mine.xp + 1 : null,
  };
}

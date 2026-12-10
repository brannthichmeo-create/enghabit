import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { LeaderboardQueryInput, LeaderboardResult, LocalDate, MyWeeklyStanding } from '@enghabit/shared';
import * as leaderboardApi from './leaderboard.api';

export const leaderboardKeys = {
  all: ['leaderboard'] as const,
  me: () => ['leaderboard', 'me'] as const,
  filter: (
    range: LeaderboardQueryInput['range'],
    metric: LeaderboardQueryInput['metric'],
    scope: LeaderboardQueryInput['scope'],
    date: LocalDate | null,
  ) => ['leaderboard', range, metric, scope, range === 'all' ? null : date] as const,
};

/**
 * `date` = một ngày trong tuần/tháng muốn xem, `null` = kỳ hiện tại. Giữ `null` cho kỳ
 * hiện tại (không điền sẵn ngày hôm nay) để khi qua nửa đêm cuối kỳ, lần tải lại tự sang
 * kỳ mới thay vì đứng mãi ở kỳ vừa chốt.
 */
export function useLeaderboard(
  range: LeaderboardQueryInput['range'],
  metric: LeaderboardQueryInput['metric'],
  scope: LeaderboardQueryInput['scope'] = 'all',
  date: LocalDate | null = null,
): UseQueryResult<LeaderboardResult> {
  return useQuery({
    queryKey: leaderboardKeys.filter(range, metric, scope, date),
    queryFn: () => leaderboardApi.getLeaderboard(range, metric, scope, date),
    // Giữ bảng cũ trong lúc đổi khoảng/tiêu chí để danh sách không nháy trắng một nhịp.
    placeholderData: (previous) => previous,
    // Kỳ đã chốt số thì không còn gì thay đổi để tải lại.
    refetchInterval: (query) => (query.state.data?.period?.isCurrent === false ? false : 30_000),
  });
}

export function useMyStanding(enabled = true): UseQueryResult<MyWeeklyStanding> {
  return useQuery({ queryKey: leaderboardKeys.me(), queryFn: leaderboardApi.getMyStanding, enabled });
}

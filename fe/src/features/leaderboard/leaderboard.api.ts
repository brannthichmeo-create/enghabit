import type { LeaderboardQueryInput, LeaderboardResult, LocalDate } from '@enghabit/shared';
import { apiClient } from '../../shared/lib/api-client';

export async function getLeaderboard(
  range: LeaderboardQueryInput['range'],
  metric: LeaderboardQueryInput['metric'],
  scope: LeaderboardQueryInput['scope'],
  date: LocalDate | null,
): Promise<LeaderboardResult> {
  const { data } = await apiClient.get<LeaderboardResult>('/leaderboard', {
    params: { range, metric, scope, ...(date && range !== 'all' ? { date } : {}) },
  });
  return data;
}

import type {
  ActivityCalendar,
  LearningInsights,
  LearningReport,
  LevelSummary,
  ReportRangeInput,
  StatsRangeInput,
  StatsSummary,
  StreakSummary,
} from '@enghabit/shared';
import { apiClient } from '../../shared/lib/api-client';

export async function getSummary(range: StatsRangeInput['range']): Promise<StatsSummary> {
  const { data } = await apiClient.get<StatsSummary>('/statistics/summary', { params: { range } });
  return data;
}

/** Báo cáo học tập cho khoảng ngày người học tự chọn. */
export async function getReport(range: ReportRangeInput): Promise<LearningReport> {
  const { data } = await apiClient.get<LearningReport>('/statistics/report', { params: range });
  return data;
}

/** Tuần này so với tuần trước + giờ học hay nhất — khối "Chỉ số học tập" ở trang Tổng quan. */
export async function getInsights(): Promise<LearningInsights> {
  const { data } = await apiClient.get<LearningInsights>('/statistics/insights');
  return data;
}

export async function getStreak(): Promise<StreakSummary> {
  const { data } = await apiClient.get<StreakSummary>('/statistics/streak');
  return data;
}

/** Lịch hoạt động 12 tháng gần nhất cho biểu đồ dạng lịch. */
export async function getCalendar(months = 12): Promise<ActivityCalendar> {
  const { data } = await apiClient.get<ActivityCalendar>('/statistics/calendar', { params: { months } });
  return data;
}

export async function getLevel(): Promise<LevelSummary> {
  const { data } = await apiClient.get<LevelSummary>('/statistics/level');
  return data;
}

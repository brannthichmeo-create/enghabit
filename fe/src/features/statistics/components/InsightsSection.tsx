import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BellRing, Clock, Crosshair, Layers, Minus, Trophy, TrendingDown, TrendingUp, CalendarRange } from 'lucide-react';
import {
  FeatureKey,
  accuracyPercent,
  percentChange,
  type AccuracyWindow,
  type LearningInsights,
  type LocalDate,
  type MyWeeklyStanding,
  type StudyInsights,
} from '@enghabit/shared';
import { Card, ErrorState, Skeleton } from '../../../shared/components/ui';
import { getErrorMessage } from '../../../shared/lib/api-client';
import { useLocale, useT } from '../../../shared/i18n/language';
import { useFeatureFlags, useFeatureQueryEnabled } from '../../feature-flags/feature-flag.hooks';
import { useStudyInsights } from '../../study/study.hooks';
import { useMyStanding } from '../../leaderboard/leaderboard.hooks';
import { useLearningInsights } from '../statistics.hooks';

/**
 * Khối "Chỉ số học tập" ở trang Tổng quan: sáu ô nhỏ trả lời "mình học có hiệu quả không",
 * bổ sung cho phần "hôm nay phải làm gì" phía trên.
 *
 * Ba ô đầu đọc dữ liệu thẻ (`/study/insights`, cần Thư viện), ô Hạng tuần cần Bảng xếp
 * hạng, ô Lịch ôn cần Ôn tập; tính năng tắt thì ô đó không vẽ và không gọi API — gọi rồi
 * chỉ nhận 404 và một khối lỗi đỏ giữa trang chủ. Hai ô còn lại đọc `ActivityLog` nên luôn có.
 *
 * Mỗi ô tự tải và tự báo lỗi: một API chậm không được giữ cả khối ở trạng thái đang tải.
 */
export function InsightsSection(): JSX.Element {
  const t = useT();
  const flags = useFeatureFlags();
  const studyEnabled = useFeatureQueryEnabled(FeatureKey.VOCABULARY);
  const rankEnabled = useFeatureQueryEnabled(FeatureKey.LEADERBOARD);

  const study = useStudyInsights(studyEnabled);
  const learning = useLearningInsights();
  const standing = useMyStanding(rankEnabled);

  const showStudy = flags[FeatureKey.VOCABULARY];
  const showForecast = showStudy && flags[FeatureKey.FLASHCARDS];
  const showRank = flags[FeatureKey.LEADERBOARD];

  return (
    <section aria-labelledby="dash-insights-title">
      <h2 id="dash-insights-title" className="mb-3 font-semibold text-on-page">
        {t('Chỉ số học tập')}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {showStudy && (
          <Tile title={t('Vốn từ')} icon={Layers} query={study}>
            {(data) => <VocabBody memory={data.memory} />}
          </Tile>
        )}
        {showForecast && (
          <Tile title={t('Lịch ôn 7 ngày tới')} icon={CalendarRange} query={study}>
            {(data) => <ForecastBody forecast={data.forecast} />}
          </Tile>
        )}
        {showStudy && (
          <Tile title={t('Độ chính xác')} icon={Crosshair} query={study}>
            {(data) => <AccuracyBody accuracy={data.accuracy} />}
          </Tile>
        )}
        <Tile title={t('Tuần này')} icon={TrendingUp} query={learning}>
          {(data) => <WeekBody week={data.week} />}
        </Tile>
        {showRank && (
          <Tile title={t('Hạng tuần này')} icon={Trophy} query={standing}>
            {(data) => <RankBody standing={data} />}
          </Tile>
        )}
        <Tile title={t('Giờ học quen thuộc')} icon={Clock} query={learning}>
          {(data) => <HoursBody hours={data.hours} />}
        </Tile>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Khung ô
// ---------------------------------------------------------------------------

interface TileQuery<T> {
  data: T | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => unknown;
}

function Tile<T>({
  title,
  icon: Icon,
  query,
  children,
}: {
  title: string;
  icon: typeof Layers;
  query: TileQuery<T>;
  children: (data: T) => ReactNode;
}): JSX.Element {
  return (
    <Card className="flex h-full flex-col !p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-content-soft">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-soft text-brand-strong">
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        {title}
      </h3>
      <div className="mt-3 flex flex-1 flex-col">
        {query.isLoading && <Skeleton className="h-24 w-full" />}
        {query.isError && <ErrorState message={getErrorMessage(query.error)} onRetry={() => void query.refetch()} />}
        {query.data !== undefined && children(query.data)}
      </div>
    </Card>
  );
}

/** Con số chính của ô — to, đậm, số đều nhau để các ô thẳng hàng. */
function BigNumber({ children, suffix }: { children: ReactNode; suffix?: ReactNode }): JSX.Element {
  return (
    <p className="flex items-baseline gap-1.5">
      <span className="text-3xl font-bold tabular-nums text-content">{children}</span>
      {suffix && <span className="text-sm text-content-muted">{suffix}</span>}
    </p>
  );
}

/**
 * Mũi tên tăng/giảm. Khác nhau ở HÌNH (mũi tên lên/xuống/gạch ngang) chứ không chỉ ở màu,
 * để người không phân biệt được xanh/đỏ vẫn đọc ra.
 */
function Trend({ delta, label }: { delta: number | null; label: string }): JSX.Element | null {
  if (delta === null) return null;
  const Icon = delta > 0 ? TrendingUp : delta < 0 ? TrendingDown : Minus;
  const tone =
    delta > 0 ? 'bg-success-soft text-success' : delta < 0 ? 'bg-danger-soft text-danger' : 'bg-sunken text-content-muted';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${tone}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {label}
    </span>
  );
}

function TileLink({ to, children }: { to: string; children: ReactNode }): JSX.Element {
  return (
    <Link
      to={to}
      className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-semibold text-brand-strong hover:underline"
    >
      {children}
      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
    </Link>
  );
}

// ---------------------------------------------------------------------------
// 1. Vốn từ
// ---------------------------------------------------------------------------

const MEMORY_SEGMENTS = [
  { key: 'mastered', label: 'Đã thuộc', bar: 'bg-success' },
  { key: 'learning', label: 'Đang học', bar: 'bg-brand' },
  { key: 'weak', label: 'Yếu', bar: 'bg-danger' },
] as const;

function VocabBody({ memory }: { memory: StudyInsights['memory'] }): JSX.Element {
  const t = useT();
  const learned = memory.learning + memory.mastered + memory.weak;
  const total = learned + memory.new;

  if (total === 0) {
    return (
      <>
        <p className="text-sm text-content-muted">{t('Bạn chưa học thẻ nào. Chọn một bộ thẻ để bắt đầu xây vốn từ.')}</p>
        <TileLink to="/library">{t('Mở Thư viện')}</TileLink>
      </>
    );
  }

  return (
    <>
      <BigNumber suffix={t('từ đã học')}>{learned}</BigNumber>
      {/* Phần còn trống của thanh là thẻ Mới — không tô, để "chưa học" trông đúng là chưa có gì. */}
      <div
        className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-sunken"
        role="img"
        aria-label={t('{mastered} đã thuộc, {learning} đang học, {weak} yếu, {fresh} chưa học', {
          mastered: memory.mastered,
          learning: memory.learning,
          weak: memory.weak,
          fresh: memory.new,
        })}
      >
        {MEMORY_SEGMENTS.map((segment) =>
          memory[segment.key] > 0 ? (
            <span key={segment.key} className={segment.bar} style={{ width: `${(memory[segment.key] / total) * 100}%` }} />
          ) : null,
        )}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
        {MEMORY_SEGMENTS.map((segment) => (
          <li key={segment.key} className="flex items-center gap-1.5 text-content-soft">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${segment.bar}`} aria-hidden />
            <span className="flex-1">{t(segment.label)}</span>
            <span className="font-semibold tabular-nums text-content">{memory[segment.key]}</span>
          </li>
        ))}
        <li className="flex items-center gap-1.5 text-content-soft">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-line-strong bg-sunken" aria-hidden />
          <span className="flex-1">{t('Chưa học')}</span>
          <span className="font-semibold tabular-nums text-content">{memory.new}</span>
        </li>
      </ul>
    </>
  );
}

// ---------------------------------------------------------------------------
// 2. Lịch ôn 7 ngày tới
// ---------------------------------------------------------------------------

function weekdayLabel(date: LocalDate, locale: string): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  // Giữa trưa UTC để múi giờ nào cũng ra đúng thứ của ngày đó.
  return new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, month - 1, day, 12)),
  );
}

function ForecastBody({ forecast }: { forecast: StudyInsights['forecast'] }): JSX.Element {
  const t = useT();
  const locale = useLocale();
  const total = forecast.reduce((sum, day) => sum + day.count, 0);
  const peak = Math.max(1, ...forecast.map((day) => day.count));

  return (
    <>
      <BigNumber suffix={t('thẻ trong 7 ngày')}>{total}</BigNumber>
      <ol className="mt-3 grid h-24 grid-cols-7 items-end gap-1.5" aria-label={t('Số thẻ cần ôn mỗi ngày')}>
        {forecast.map((day, index) => (
          <li key={day.date} className="flex h-full flex-col items-center justify-end gap-1">
            <span className="text-[11px] font-semibold tabular-nums text-content-soft">{day.count}</span>
            <span
              className={`w-full rounded-t-md ${index === 0 ? 'bg-brand' : 'bg-brand/40'}`}
              // Ngày 0 thẻ vẫn có một vạch mảnh để cột không "biến mất" khỏi trục.
              style={{ height: `${Math.max(4, (day.count / peak) * 56)}px` }}
              aria-hidden
            />
            <span className={`text-[11px] ${index === 0 ? 'font-semibold text-content' : 'text-content-muted'}`}>
              {index === 0 ? t('Nay') : weekdayLabel(day.date, locale)}
            </span>
          </li>
        ))}
      </ol>
      <TileLink to="/review">{t('Ôn ngay')}</TileLink>
    </>
  );
}

// ---------------------------------------------------------------------------
// 3. Độ chính xác
// ---------------------------------------------------------------------------

function AccuracyBody({ accuracy }: { accuracy: StudyInsights['accuracy'] }): JSX.Element {
  const t = useT();
  const pct = (window: AccuracyWindow): number => accuracyPercent(window.correct, window.total);

  if (accuracy.last30.total === 0) {
    return (
      <p className="text-sm text-content-muted">
        {t('Chưa làm câu trắc nghiệm nào trong 30 ngày qua. Flashcard không chấm điểm nên không tính vào đây.')}
      </p>
    );
  }

  // So bằng ĐIỂM PHẦN TRĂM, không bằng "% thay đổi": 80% → 88% là +8 điểm, không phải +10%.
  const delta =
    accuracy.last7.total > 0 && accuracy.previous7.total > 0 ? pct(accuracy.last7) - pct(accuracy.previous7) : null;

  return (
    <>
      {accuracy.last7.total > 0 ? (
        <BigNumber suffix={t('trong 7 ngày')}>{`${pct(accuracy.last7)}%`}</BigNumber>
      ) : (
        <p className="text-sm text-content-muted">{t('Tuần này chưa làm câu trắc nghiệm nào.')}</p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Trend
          delta={delta}
          label={t('{n} điểm so với 7 ngày trước', { n: delta !== null && delta > 0 ? `+${delta}` : String(delta ?? 0) })}
        />
      </div>
      <dl className="mt-3 space-y-1 text-xs text-content-soft">
        <div className="flex justify-between gap-2">
          <dt>{t('Đúng trong 7 ngày')}</dt>
          <dd className="tabular-nums text-content">
            {accuracy.last7.correct}/{accuracy.last7.total}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt>{t('Độ chính xác 30 ngày')}</dt>
          <dd className="tabular-nums text-content">{pct(accuracy.last30)}%</dd>
        </div>
      </dl>
    </>
  );
}

// ---------------------------------------------------------------------------
// 4. Tuần này so với tuần trước
// ---------------------------------------------------------------------------

function WeekBody({ week }: { week: LearningInsights['week'] }): JSX.Element {
  const t = useT();
  const change = percentChange(week.current.activities, week.previous.activities);

  return (
    <>
      <BigNumber suffix={t('/ {n} ngày có học', { n: week.daysElapsed })}>{week.current.studyDays}</BigNumber>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {change !== null ? (
          <Trend delta={change} label={t('{n}% hoạt động', { n: change > 0 ? `+${change}` : String(change) })} />
        ) : (
          week.current.activities > 0 && (
            <span className="text-xs text-content-muted">{t('Cùng kỳ tuần trước chưa học — khởi đầu tốt!')}</span>
          )
        )}
      </div>
      <dl className="mt-3 space-y-1 text-xs text-content-soft">
        <div className="flex justify-between gap-2">
          <dt>{t('Hoạt động tuần này')}</dt>
          <dd className="tabular-nums text-content">{week.current.activities}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt>{t('Cùng kỳ tuần trước')}</dt>
          <dd className="tabular-nums text-content">
            {t('{days} ngày · {n} hoạt động', { days: week.previous.studyDays, n: week.previous.activities })}
          </dd>
        </div>
      </dl>
    </>
  );
}

// ---------------------------------------------------------------------------
// 5. Hạng tuần này
// ---------------------------------------------------------------------------

function RankBody({ standing }: { standing: MyWeeklyStanding }): JSX.Element {
  const t = useT();

  if (standing.rank === null) {
    return (
      <>
        <p className="text-sm text-content-muted">
          {t('Tuần này bạn chưa có mặt trên bảng. Học một bài là có hạng ngay.')}
        </p>
        <TileLink to="/leaderboard">{t('Xem bảng xếp hạng')}</TileLink>
      </>
    );
  }

  return (
    <>
      <BigNumber suffix={t('trên {n} người', { n: standing.totalRanked })}>{`#${standing.rank}`}</BigNumber>
      <p className="mt-2 text-sm text-content-soft">
        {standing.xpToNextRank === null
          ? t('Bạn đang dẫn đầu tuần này!')
          : t('Còn {n} XP để vượt lên hạng {rank}', { n: standing.xpToNextRank, rank: standing.rank - 1 })}
      </p>
      <p className="mt-1 text-xs tabular-nums text-content-muted">{t('{n} XP tuần này', { n: standing.xp })}</p>
      <TileLink to="/leaderboard">{t('Xem bảng xếp hạng')}</TileLink>
    </>
  );
}

// ---------------------------------------------------------------------------
// 6. Giờ học quen thuộc
// ---------------------------------------------------------------------------

function hourRange(hour: number): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(hour)}:00 – ${pad((hour + 1) % 24)}:00`;
}

function HoursBody({ hours }: { hours: LearningInsights['hours'] }): JSX.Element {
  const t = useT();
  const peak = Math.max(1, ...hours.counts);

  return (
    <>
      {hours.bestHour === null ? (
        <p className="text-sm text-content-muted">
          {t('Chưa đủ dữ liệu. Học thêm vài ngày để thấy khung giờ bạn hay học nhất.')}
        </p>
      ) : (
        <>
          <BigNumber>{hourRange(hours.bestHour)}</BigNumber>
          <p className="mt-1 text-xs text-content-muted">{t('Khung giờ bạn học nhiều nhất 30 ngày qua')}</p>
        </>
      )}
      {/* 24 cột mảnh, cột của giờ hay học nhất tô đậm; trục chỉ ghi 0h, 6h, 12h, 18h cho đỡ rối. */}
      <div className="mt-3" aria-hidden>
        <div className="flex h-12 items-end gap-px">
          {hours.counts.map((count, hour) => (
            <span
              key={hour}
              className={`flex-1 rounded-t-sm ${hour === hours.bestHour ? 'bg-brand' : 'bg-brand/30'}`}
              style={{ height: `${Math.max(2, (count / peak) * 48)}px` }}
            />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] tabular-nums text-content-muted">
          <span>0h</span>
          <span>6h</span>
          <span>12h</span>
          <span>18h</span>
          <span>24h</span>
        </div>
      </div>
      {hours.bestHour !== null && (
        <TileLink to="/profile?tab=reminders">
          <BellRing className="h-3.5 w-3.5" aria-hidden />
          {t('Đặt nhắc học lúc {time}', { time: `${String(hours.bestHour).padStart(2, '0')}:00` })}
        </TileLink>
      )}
    </>
  );
}

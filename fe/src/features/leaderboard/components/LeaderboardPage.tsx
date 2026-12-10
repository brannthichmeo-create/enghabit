import { useEffect, useState } from 'react';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Flame,
  Layers,
  Lock,
  Medal,
  RefreshCw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  FeatureKey,
  addDays,
  resolveLeaderboardPeriod,
  todayLocalDate,
  type LeaderboardEntry,
  type LeaderboardMetric,
  type LeaderboardPeriod,
  type LeaderboardQueryInput,
  type LocalDate,
} from '@enghabit/shared';
import { getErrorMessage } from '../../../shared/lib/api-client';
import { formatDateTime } from '../../../shared/lib/date-time';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  PageHeader,
  SkeletonList,
} from '../../../shared/components/ui';
import { Avatar } from '../../../shared/components/Sidebar';
import { useLocale, useT } from '../../../shared/i18n/language';
import { useCurrentUser } from '../../auth/auth.store';
import { useLeaderboard } from '../leaderboard.hooks';
import { useFeatureQueryEnabled } from '../../feature-flags/feature-flag.hooks';
import { UserProfileDialog } from '../../friends/components/UserProfileDialog';

/**
 * Bảng xếp hạng người học.
 *
 * Hai trục lọc ĐỘC LẬP với nhau: tiêu chí xếp hạng (điểm học tập / hoạt động) và
 * khoảng thời gian (tuần / tháng / toàn thời gian) — không phải bốn bảng cố định, nên
 * chọn một tiêu chí không giới hạn khoảng thời gian nào cả.
 *
 * - **Điểm học tập (XP):** cùng công thức với cấp độ ở trang cá nhân, nên không bao
 *   giờ có chuyện "cấp của tôi nói một đằng, thứ hạng nói một nẻo".
 * - **Hoạt động:** tổng số lượt bất kể loại, không quy đổi qua XP. XP thiên vị hoạt
 *   động nặng điểm (một bài kiểm tra = 20 XP = năm lượt ôn thẻ), nên đây là chỗ để người ôn
 *   đều đặn nhiều việc nhỏ so tài mà không bị lép vế.
 *
 * Cấp độ hiện cạnh tên luôn là cấp độ của CẢ HÀNH TRÌNH, không đổi theo hai trục lọc
 * trên — xem ghi chú ở `LeaderboardEntry.level`.
 *
 * Bảng Tuần và Tháng chọn được kỳ để xem (`PeriodPanel`). Kỳ hiện tại có đồng hồ đếm
 * ngược tới lúc chốt; kỳ đã qua là kết quả đã chốt số, không tải lại định kỳ nữa.
 */

const RANGE_LABELS: Record<LeaderboardQueryInput['range'], string> = {
  week: 'Tuần',
  month: 'Tháng',
  all: 'Từ trước tới nay',
};

const METRIC_LABELS: Record<LeaderboardMetric, string> = {
  xp: 'Điểm học tập',
  activities: 'Hoạt động',
};

const METRIC_ICONS: Record<LeaderboardMetric, typeof Sparkles> = {
  xp: Sparkles,
  activities: Layers,
};

/** Số người được đưa lên bục. Dưới ngần này thì bục trông trống trải, hiện danh sách thường. */
const PODIUM_SIZE = 3;

export function LeaderboardPage(): JSX.Element {
  const t = useT();
  const locale = useLocale();
  const [range, setRange] = useState<LeaderboardQueryInput['range']>('all');
  /** Một ngày trong kỳ đang xem; `null` = kỳ hiện tại (xem `useLeaderboard`). */
  const [date, setDate] = useState<LocalDate | null>(null);
  const [metric, setMetric] = useState<LeaderboardMetric>('xp');
  const [scope, setScope] = useState<LeaderboardQueryInput['scope']>('all');
  const [profileId, setProfileId] = useState<string | null>(null);
  const friendsEnabled = useFeatureQueryEnabled(FeatureKey.FRIENDS);
  const effectiveScope = friendsEnabled && scope === 'friends' ? 'friends' : 'all';
  const board = useLeaderboard(range, metric, effectiveScope, date);
  const period = range === 'all' ? null : board.data?.period ?? null;

  useEffect(() => {
    if (!friendsEnabled && scope === 'friends') setScope('all');
  }, [friendsEnabled, scope]);

  const entries = board.data?.entries ?? [];
  const hasPodium = entries.length >= PODIUM_SIZE;
  const podium = hasPodium ? entries.slice(0, PODIUM_SIZE) : [];
  const rest = hasPodium ? entries.slice(PODIUM_SIZE) : entries;

  return (
    <div>
      <PageHeader
        title={t('Bảng xếp hạng')}
        description={t('So sánh điểm học tập với những người học khác')}
      />

      {/*
        Hai nhóm tab đẩy về hai đầu trên màn đủ rộng để đối xứng với PageHeader phía
        trên — tiêu chí xếp hạng là lựa chọn CHÍNH nên bám lề trái cùng tiêu đề, khoảng
        thời gian là lựa chọn phụ nên bám lề phải. Màn hẹp bỏ `justify-between` vì hai
        nhóm sát mép hai bên trên khổ hẹp trông rời rạc hơn là đứng cạnh nhau.
      */}
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 sm:justify-between">
        <div
          className="flex gap-1 rounded-lg bg-sunken p-1"
          role="tablist"
          aria-label={t('Xếp theo')}
        >
          {(Object.keys(METRIC_LABELS) as LeaderboardMetric[]).map((key) => {
            const Icon = METRIC_ICONS[key];
            return (
              <button
                key={key}
                role="tab"
                aria-selected={metric === key}
                onClick={() => setMetric(key)}
                className={`flex items-center gap-1.5 rounded-md px-4 py-1.5 text-sm transition ${
                  metric === key
                    ? 'bg-surface font-medium text-content shadow-sm'
                    : 'text-content-soft'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {t(METRIC_LABELS[key])}
              </button>
            );
          })}
        </div>

        {friendsEnabled && <div
          className="flex gap-1 rounded-lg bg-sunken p-1"
          role="tablist"
          aria-label={t('Phạm vi bạn bè')}
        >
          <button
            role="tab"
            aria-selected={scope === 'all'}
            onClick={() => setScope('all')}
            className={`rounded-md px-3 py-1.5 text-sm transition ${scope === 'all' ? 'bg-surface font-medium text-content shadow-sm' : 'text-content-soft'}`}
          >
            {t('Tất cả')}
          </button>
          <button
            role="tab"
            aria-selected={scope === 'friends'}
            onClick={() => setScope('friends')}
            className={`rounded-md px-3 py-1.5 text-sm transition ${scope === 'friends' ? 'bg-surface font-medium text-content shadow-sm' : 'text-content-soft'}`}
          >
            {t('Bạn bè')}
          </button>
        </div>}

        <div
          className="flex gap-1 rounded-lg bg-sunken p-1"
          role="tablist"
          aria-label={t('Khoảng thời gian')}
        >
          {(Object.keys(RANGE_LABELS) as LeaderboardQueryInput['range'][]).map((key) => (
            <button
              key={key}
              role="tab"
              aria-selected={range === key}
              onClick={() => {
                setRange(key);
                // Đổi tuần ↔ tháng thì về kỳ hiện tại: tháng đang xem không suy ra được tuần nào.
                setDate(null);
              }}
              className={`rounded-md px-4 py-1.5 text-sm transition ${
                range === key
                  ? 'bg-surface font-medium text-content shadow-sm'
                  : 'text-content-soft'
              }`}
            >
              {t(RANGE_LABELS[key])}
            </button>
          ))}
        </div>
      </div>

      {period && (
        <PeriodPanel
          range={range as 'week' | 'month'}
          period={period}
          onNavigate={setDate}
          onClosed={() => void board.refetch()}
        />
      )}

      {board.data && (
        <p className="mb-3 flex items-center gap-1.5 text-xs text-on-page-muted">
          <RefreshCw className="h-3 w-3 shrink-0" aria-hidden />
          {t('Cập nhật lần cuối: {time}', { time: formatDateTime(board.data.generatedAt, locale) })}
        </p>
      )}

      {board.isLoading && <SkeletonList rows={5} />}
      {board.isError && <ErrorMessage>{getErrorMessage(board.error)}</ErrorMessage>}

      {board.data && entries.length === 0 && (
        <EmptyState
          icon={Trophy}
          title={t('Chưa ai có điểm trong khoảng này')}
          description={t('Học vài phút là bạn đứng đầu bảng ngay.')}
        />
      )}

      {/*
        Ba hạng đầu tách hẳn ra thành bục, không nằm chung danh sách nữa.
        `items-end` cộng với ô hạng nhất cao hơn tạo ra dáng bục thật — thứ hạng đọc
        được bằng CHIỀU CAO chứ không chỉ bằng màu, nên người mù màu vẫn thấy (R21).
        Thứ tự trên màn rộng là 2 – 1 – 3 như bục trao giải; màn hẹp xếp dọc 1 – 2 – 3
        theo đúng thứ tự đọc.

        Cả cụm còn nằm trong một khung riêng — viền màu nhấn dày hơn hẳn viền
        `border-line` của Card thường phía dưới, để mắt nhận ra "đây là khu vực đặc
        biệt" trước cả khi đọc số hạng. Nền để `surface` trung tính (không dùng
        accent-soft) vì ô hạng nhất bên trong đã dùng chính accent-soft — tô cả khung
        ngoài cùng màu sẽ làm ô hạng nhất mất viền phân biệt với nền của nó.

        HUY HIỆU HẠNG THÒ LÊN 14px TRÊN MÉP THẺ (`-top-3.5`), nên hai khoảng cách dưới
        đây phải LỚN HƠN 14px, nếu không huy hiệu đè lên thứ nằm trên nó:
         - `pt` của khung: chừa chỗ cho huy hiệu ô cao nhất, không thì nó nằm đè lên
           chính đường viền của khung.
         - `gap-y` của lưới: màn hẹp xếp dọc nên huy hiệu ô dưới thò lên đè vào đáy ô
           trên. Màn rộng chỉ có một hàng nên `gap-y` không dùng tới, và ngược lại màn
           hẹp chỉ một cột nên `gap-x` không dùng tới — tách hai chiều để mỗi khổ màn
           lấy đúng số nó cần.
        Sửa `-top-3.5` thì phải chỉnh lại cả hai số này.
      */}
      {podium.length > 0 && (
        <div className="mb-4 rounded-2xl border-2 border-accent/50 bg-surface px-3 pb-3 pt-6 shadow-card sm:px-4 sm:pb-4 sm:pt-7">
          <div
            key={metric}
            className="grid animate-fade-in gap-x-3 gap-y-7 sm:grid-cols-3 sm:items-end"
          >
            {podium.map((entry) => (
              <PodiumCard
                key={entry.userId}
                entry={entry}
                metric={metric}
                onOpenProfile={setProfileId}
              />
            ))}
          </div>
        </div>
      )}

      {rest.length > 0 && (
        <Card>
          <ul className="divide-y divide-line">
            {rest.map((entry) => (
              <li key={entry.userId}>
                <Row entry={entry} metric={metric} onOpenProfile={setProfileId} />
              </li>
            ))}
          </ul>

          {/* Người đang xem nằm ngoài top: kéo riêng xuống dưới, tách bằng đường kẻ đậm
              để không ai tưởng mình đang đứng ngay sau người cuối cùng của bảng. */}
          {board.data?.me && (
            <div className="mt-2 border-t-2 border-dashed border-line pt-2">
              <Row entry={board.data.me} metric={metric} onOpenProfile={setProfileId} />
            </div>
          )}
        </Card>
      )}

      {/* Người đang xem ngoài top mà danh sách dưới bục rỗng — vẫn phải thấy mình ở đâu */}
      {rest.length === 0 && board.data?.me && (
        <Card>
          <Row entry={board.data.me} metric={metric} onOpenProfile={setProfileId} />
        </Card>
      )}

      {board.data && board.data.totalRanked > 0 && (
        <p className="mt-3 text-xs text-on-page-muted">
          {t('{n} người có điểm trong khoảng này', { n: board.data.totalRanked })}
        </p>
      )}
      {profileId && <UserProfileDialog publicId={profileId} onClose={() => setProfileId(null)} />}
    </div>
  );
}

/**
 * Chọn kỳ của bảng Tuần/Tháng, kèm trạng thái của kỳ: còn bao lâu nữa chốt, hay đã chốt.
 *
 * Nút "kỳ sau" khoá ở kỳ hiện tại (kỳ chưa tới không có gì để xếp), nút "kỳ trước" khoá
 * khi đã lùi tới kỳ chứa hoạt động sớm nhất của hệ thống — lùi thêm chỉ ra bảng rỗng.
 */
function PeriodPanel({
  range,
  period,
  onNavigate,
  onClosed,
}: {
  range: 'week' | 'month';
  period: LeaderboardPeriod;
  onNavigate: (date: LocalDate | null) => void;
  onClosed: () => void;
}): JSX.Element {
  const t = useT();
  const locale = useLocale();
  const user = useCurrentUser();
  const isWeek = range === 'week';
  const canGoBack = period.earliestDate !== null && period.from > period.earliestDate;

  const goNext = (): void => {
    const next = addDays(period.to, 1);
    const today = todayLocalDate(user?.timezone ?? 'Asia/Ho_Chi_Minh');
    // Tới kỳ hiện tại thì trả về `null` chứ không giữ ngày cụ thể — xem `useLeaderboard`.
    onNavigate(resolveLeaderboardPeriod(range, next, today).isCurrent ? null : next);
  };

  return (
    <Card className="mb-3 !p-4">
      {period.isCurrent ? (
        <div className="flex flex-col items-center gap-2">
          <p className="flex items-center gap-1.5 text-sm text-content-soft">
            <Clock className="h-4 w-4 shrink-0 text-brand-strong" aria-hidden />
            {t(isWeek ? 'Bảng xếp hạng tuần đóng sau:' : 'Bảng xếp hạng tháng đóng sau:')}
          </p>
          <Countdown target={period.closesAt} onDone={onClosed} />
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Badge tone="slate" icon={Lock}>
            {t('Đã kết thúc lúc {time}', { time: formatDateTime(period.closesAt, locale) })}
          </Badge>
          <button
            type="button"
            onClick={() => onNavigate(null)}
            className="text-xs font-medium text-brand-strong hover:underline"
          >
            {t(isWeek ? 'Về tuần này' : 'Về tháng này')}
          </button>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
        <Button
          variant="secondary"
          size="sm"
          icon={ChevronLeft}
          disabled={!canGoBack}
          onClick={() => onNavigate(addDays(period.from, -1))}
        >
          {t(isWeek ? 'Tuần trước' : 'Tháng trước')}
        </Button>

        <p className="min-w-0 text-center text-sm font-semibold text-content sm:text-base" aria-live="polite">
          {isWeek
            ? t('Tuần {from} – {to}', {
                from: formatDay(period.from, locale, false),
                to: formatDay(period.to, locale, true),
              })
            : formatMonth(period.from, locale)}
        </p>

        <Button variant="secondary" size="sm" disabled={period.isCurrent} onClick={goNext}>
          {t(isWeek ? 'Tuần sau' : 'Tháng sau')}
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </Button>
      </div>
    </Card>
  );
}

/** LocalDate là nhãn ngày, nên định dạng ở UTC — định dạng theo giờ máy là lệch một ngày. */
function formatDay(date: LocalDate, locale: string, withYear: boolean): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(locale, {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    ...(withYear ? { year: 'numeric' } : {}),
  });
}

function formatMonth(date: LocalDate, locale: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(locale, {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  });
}

const SECOND = 1000;
const COUNTDOWN_UNITS = [
  { label: 'Ngày', ms: 86_400 * SECOND },
  { label: 'Giờ', ms: 3_600 * SECOND },
  { label: 'Phút', ms: 60 * SECOND },
  { label: 'Giây', ms: SECOND },
] as const;

/**
 * Đồng hồ đếm ngược tới `target`. Hết giờ thì gọi `onDone` MỘT lần để tải bảng của kỳ
 * mới — không thì màn hình đứng ở 00:00:00:00 tới lượt tải lại định kỳ kế tiếp.
 *
 * `role="timer"` không tự đọc to mỗi giây (aria-live mặc định off); nhãn đầy đủ nằm ở
 * `aria-label` cho trình đọc màn hình đọc khi được hỏi tới.
 */
function Countdown({ target, onDone }: { target: string; onDone: () => void }): JSX.Element {
  const t = useT();
  const targetMs = new Date(target).getTime();
  const [now, setNow] = useState(() => Date.now());
  const remaining = Math.max(0, targetMs - now);
  const done = remaining === 0;

  useEffect(() => {
    if (done) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), SECOND);
    return () => window.clearInterval(id);
  }, [done]);

  useEffect(() => {
    if (done) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ gọi một lần lúc vừa hết giờ
  }, [done]);

  let rest = remaining;
  const parts = COUNTDOWN_UNITS.map((unit) => {
    const value = Math.floor(rest / unit.ms);
    rest -= value * unit.ms;
    return { label: unit.label, value };
  });

  return (
    <div
      role="timer"
      aria-label={t('{d} ngày {h} giờ {m} phút {s} giây', {
        d: Math.floor(remaining / COUNTDOWN_UNITS[0].ms),
        h: Math.floor(remaining / COUNTDOWN_UNITS[1].ms) % 24,
        m: Math.floor(remaining / COUNTDOWN_UNITS[2].ms) % 60,
        s: Math.floor(remaining / SECOND) % 60,
      })}
      className="flex items-start gap-1.5"
    >
      {parts.map((part, index) => (
        <div key={part.label} className="flex items-start gap-1.5" aria-hidden>
          {index > 0 && <span className="pt-1.5 text-lg font-bold text-content-muted">:</span>}
          <div className="flex flex-col items-center">
            <span className="min-w-[2.75rem] rounded-lg border border-line bg-sunken px-2 py-1.5 text-center text-lg font-bold tabular-nums text-content">
              {String(part.value).padStart(2, '0')}
            </span>
            <span className="mt-1 text-[11px] text-content-muted">{t(part.label)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Kiểu trình bày cho từng bục: vàng cho hạng nhất, bạc cho hạng nhì, đồng cho hạng ba —
 * đúng màu huy chương thật, dễ nhận ra hơn hẳn bộ màu trung tính/xanh thương hiệu cũ.
 *
 * Cả ba đều dùng chung MỘT token chữ cho badge (`text-on-accent`), không phải ba cách
 * khác nhau như bản trước. Bản trước hạng nhất dùng `text-ink` (đổi theo chế độ) và
 * hạng nhì dùng `text-on-fill` (cũng đổi theo chế độ) trong khi nền badge lại CỐ ĐỊNH —
 * ghép một cặp cố định với một cặp đổi theo chế độ khiến chữ gần như biến mất ở chế độ
 * tối (hạng nhất chỉ còn 1.59:1, hạng nhì chỉ 1.78–2.23:1, đo bằng
 * fe/scripts/check-contrast.mjs). `on-accent` không đổi theo chế độ nên không mắc lại lỗi đó.
 */
const PODIUM_STYLES = {
  1: {
    icon: Crown,
    card: 'border-accent bg-accent-soft sm:order-2 sm:pb-7',
    badge: 'bg-accent text-on-accent',
    label: 'Hạng nhất',
  },
  2: {
    icon: Medal,
    card: 'border-rank-silver bg-rank-silver-soft sm:order-1',
    badge: 'bg-rank-silver text-on-accent',
    label: 'Hạng nhì',
  },
  3: {
    icon: Award,
    card: 'border-rank-bronze bg-rank-bronze-soft sm:order-3',
    badge: 'bg-rank-bronze text-on-accent',
    label: 'Hạng ba',
  },
} as const;

/**
 * Con số lớn hiển thị theo tiêu chí đang chọn, và câu chú thích cho con số còn lại.
 *
 * Tách hàm dùng chung cho cả `PodiumCard` và `Row` để hai nơi không lệch cách trình
 * bày khi thêm tiêu chí xếp hạng mới sau này.
 */
function primaryStat(
  entry: LeaderboardEntry,
  metric: LeaderboardMetric,
  t: ReturnType<typeof useT>,
): { value: number; unit: string; secondary: string } {
  if (metric === 'activities') {
    return { value: entry.activities, unit: t('lượt'), secondary: t('{n} XP', { n: entry.xp }) };
  }
  return { value: entry.xp, unit: 'XP', secondary: t('{n} lượt', { n: entry.activities }) };
}

function PodiumCard({
  entry,
  metric,
  onOpenProfile,
}: {
  entry: LeaderboardEntry;
  metric: LeaderboardMetric;
  onOpenProfile: (publicId: string) => void;
}): JSX.Element {
  const t = useT();
  const style = PODIUM_STYLES[entry.rank as 1 | 2 | 3] ?? PODIUM_STYLES[3];
  const Icon = style.icon;
  const stat = primaryStat(entry, metric, t);

  return (
    <div
      className={`relative flex flex-col items-center rounded-2xl border-2 px-4 pb-5 pt-7 text-center shadow-card ${style.card} ${
        // `ring-offset` chỉ TÔ MÀU khe hở giữa vòng sáng và thẻ chứ không tự biết nền
        // thật là gì — phải khai đúng màu của thứ nằm NGAY SAU thẻ. Thẻ nằm trong khung
        // bục nên nền sau nó là `surface`; để `page` như trước (hồi bục còn nằm thẳng
        // trên nền trang) sẽ vẽ một khe xanh pastel giữa vòng sáng và thẻ trắng.
        entry.isMe ? 'ring-2 ring-brand ring-offset-2 ring-offset-surface' : ''
      }`}
    >
      {/* Huy hiệu hạng nằm vắt lên mép trên để ô nào cũng có một điểm neo cho mắt */}
      <span
        className={`absolute -top-3.5 flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-bold ${style.badge}`}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {entry.rank}
        <span className="sr-only">{t(style.label)}</span>
      </span>

      <button
        type="button"
        disabled={entry.isMe || !entry.publicId}
        onClick={() => entry.publicId && onOpenProfile(entry.publicId)}
        className="rounded-full disabled:cursor-default"
      >
        <Avatar
          name={entry.name}
          src={entry.avatarDataUrl}
          frameUrl={entry.avatarFrameUrl}
          size={entry.rank === 1 ? 'lg' : 'md'}
        />
      </button>

      <button
        type="button"
        disabled={entry.isMe || !entry.publicId}
        onClick={() => entry.publicId && onOpenProfile(entry.publicId)}
        className="mt-2 w-full truncate font-semibold text-content disabled:cursor-default disabled:opacity-100"
      >
        {entry.name}
      </button>

      {entry.isMe && <span className="text-xs font-medium text-brand-strong">{t('bạn')}</span>}

      <p className="mt-1 text-xs text-content-muted">{t('Cấp {n}', { n: entry.level })}</p>

      <p className="mt-2.5 text-2xl font-bold leading-none tabular-nums text-content">
        {stat.value}
      </p>
      <p className="text-xs text-content-muted">{stat.unit}</p>

      <p className="mt-2 flex items-center justify-center gap-1 text-xs text-content-muted">
        <Flame className="h-3 w-3 shrink-0" aria-hidden />
        {t('{n} ngày', { n: entry.currentStreak })}
        <span aria-hidden>·</span>
        {stat.secondary}
      </p>
    </div>
  );
}

function Row({
  entry,
  metric,
  onOpenProfile,
}: {
  entry: LeaderboardEntry;
  metric: LeaderboardMetric;
  onOpenProfile: (publicId: string) => void;
}): JSX.Element {
  const t = useT();
  const stat = primaryStat(entry, metric, t);

  return (
    <div
      className={`flex items-center gap-3 rounded-lg px-2 py-3 ${entry.isMe ? 'bg-brand-soft' : ''}`}
    >
      <span className="w-8 shrink-0 text-center text-sm font-bold tabular-nums text-content-muted">
        {entry.rank}
      </span>

      <button
        type="button"
        disabled={entry.isMe || !entry.publicId}
        onClick={() => entry.publicId && onOpenProfile(entry.publicId)}
        className="shrink-0 rounded-full disabled:cursor-default"
      >
        <Avatar name={entry.name} src={entry.avatarDataUrl} frameUrl={entry.avatarFrameUrl} />
      </button>

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2">
          <button
            type="button"
            disabled={entry.isMe || !entry.publicId}
            onClick={() => entry.publicId && onOpenProfile(entry.publicId)}
            className="truncate font-medium text-content disabled:cursor-default disabled:opacity-100"
          >
            {entry.name}
          </button>
          <span className="rounded-full bg-sunken px-1.5 py-0.5 text-[10px] font-semibold text-content-muted">
            {t('Cấp {n}', { n: entry.level })}
          </span>
          {entry.isMe && <span className="text-xs font-medium text-brand-strong">{t('bạn')}</span>}
        </span>
        <span className="flex items-center gap-1 text-xs text-content-muted">
          <Flame className="h-3 w-3 shrink-0" aria-hidden />
          {t('{n} ngày', { n: entry.currentStreak })}
          <span aria-hidden>·</span>
          {stat.secondary}
        </span>
      </span>

      <span className="shrink-0 text-right">
        <span className="block text-lg font-bold tabular-nums text-content">{stat.value}</span>
        <span className="block text-xs text-content-muted">{stat.unit}</span>
      </span>
    </div>
  );
}

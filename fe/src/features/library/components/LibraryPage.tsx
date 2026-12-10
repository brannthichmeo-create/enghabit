import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronDown, FileSpreadsheet, FolderOpen, Library, PencilLine, Plus, Search } from 'lucide-react';
import {
  FeatureKey,
  STUDY_SET_SEARCH_MAX_LENGTH,
  StudySetProgressFilter,
  VocabLevel,
  type StudySetSummary,
} from '@enghabit/shared';
import { getErrorMessage } from '../../../shared/lib/api-client';
import { Button, EmptyState, ErrorMessage, PageHeader, SkeletonList } from '../../../shared/components/ui';
import { VOCAB_LEVEL_LABELS } from '../../../shared/lib/labels';
import { useLocale, useT } from '../../../shared/i18n/language';
import { useFeature, useFeatureQueryEnabled } from '../../feature-flags/feature-flag.hooks';
import { useStudyOverview } from '../../study/study.hooks';
import { useMyStudySets, useStudySetSearch } from '../library.hooks';
import { StudySetCard, setProgressState } from './StudySetCard';
import { StudySetFormModal } from './StudySetForms';
import { ImportCardsModal } from './ImportCardsModal';

type Tab = 'discover' | 'mine';

const TABS: { key: Tab; label: string }[] = [
  { key: 'discover', label: 'Khám phá' },
  { key: 'mine', label: 'Của tôi' },
];

const PROGRESS_LABELS: Record<StudySetProgressFilter, string> = {
  [StudySetProgressFilter.NEW]: 'Chưa học',
  [StudySetProgressFilter.LEARNING]: 'Đang học',
  [StudySetProgressFilter.DONE]: 'Đã học',
};

interface Filters {
  search: string;
  level: VocabLevel | '';
  progress: StudySetProgressFilter | '';
}

const NO_FILTERS: Filters = { search: '', level: '', progress: '' };

/**
 * Thư viện bộ thẻ.
 *
 * Bố cục từ trên xuống theo mức "việc nên làm ngay":
 *   1. băng Ôn tập hôm nay — số thẻ đến hạn thật của người học, một nút đi thẳng tới ôn;
 *   2. hai hàng lối tắt — bộ thẻ của tôi, tạo bộ mới;
 *   3. thanh lọc (tab Khám phá/Của tôi, trình độ, trạng thái, ô tìm) và lưới bộ thẻ.
 *
 * Tab nằm trên URL (`?tab=mine`) để xoá bộ thẻ xong quay về đúng tab của mình. Bộ lọc
 * dùng chung cho hai tab: tab Khám phá lọc ở BE (có phân trang), tab Của tôi lọc tại chỗ
 * trên danh sách đã tải đủ — cùng một định nghĩa tiến độ (`setProgressState`).
 */
export function LibraryPage(): JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'mine' ? 'mine' : 'discover';
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const mine = useMyStudySets();

  const showTab = (next: Tab): void => setParams(next === 'discover' ? {} : { tab: next });

  return (
    <div>
      <PageHeader
        title={t('Thư viện')}
        description={t('Khám phá bộ thẻ công khai hoặc tự tạo bộ thẻ của riêng bạn')}
      />

      <div className="space-y-3">
        <ReviewHero />

        <ShortcutRow
          badge={<DateBadge />}
          title={t('Bộ thẻ của tôi')}
          tag={mine.data ? t('{n} bộ', { n: mine.data.length }) : undefined}
          description={t('Bộ bạn tự soạn, cả riêng tư lẫn công khai. Sửa thẻ, đổi chế độ hoặc học tiếp từ đây.')}
          action={
            <button type="button" onClick={() => showTab('mine')} className="ui-press rounded-lg px-3 py-2 text-sm font-semibold text-content hover:bg-sunken">
              {t('Xem')}
            </button>
          }
        />

        <ShortcutRow
          badge={
            <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-line-strong bg-brand-vivid text-on-accent">
              <PencilLine className="h-5 w-5" aria-hidden />
            </span>
          }
          title={t('Tạo bộ thẻ mới')}
          description={t('Tự soạn từng thẻ, hoặc nhập cả danh sách từ file Excel/CSV.')}
          action={
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" size="sm" icon={FileSpreadsheet} onClick={() => setImporting(true)}>
                {t('Nhập từ file')}
              </Button>
              <Button size="sm" icon={Plus} onClick={() => setCreating(true)}>
                {t('Tạo bộ thẻ')}
              </Button>
            </div>
          }
        />
      </div>

      <FilterBar tab={tab} onTab={showTab} filters={filters} onChange={setFilters} />

      {tab === 'discover' ? (
        <DiscoverTab filters={filters} />
      ) : (
        <MineTab
          sets={mine.data}
          loading={mine.isLoading}
          error={mine.isError ? getErrorMessage(mine.error) : null}
          filters={filters}
          onClear={() => setFilters(NO_FILTERS)}
          onCreate={() => setCreating(true)}
          onImport={() => setImporting(true)}
        />
      )}

      {creating && (
        <StudySetFormModal open onClose={() => setCreating(false)} onSaved={(set) => navigate(`/library/${set.id}`)} />
      )}
      {importing && <ImportCardsModal open onClose={() => setImporting(false)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Băng Ôn tập hôm nay và hai hàng lối tắt
// ---------------------------------------------------------------------------

/**
 * Băng nổi bật đầu trang: số thẻ đến hạn THẬT của người học, nút đi thẳng tới Ôn tập.
 * Tắt Ôn tập thì băng chuyển sang mời vào Học; tắt cả hai thì không vẽ.
 */
function ReviewHero(): JSX.Element | null {
  const t = useT();
  const reviewOn = useFeature(FeatureKey.FLASHCARDS);
  const learnOn = useFeature(FeatureKey.LEARN);
  const overview = useStudyOverview(useFeatureQueryEnabled(FeatureKey.FLASHCARDS));

  if (!reviewOn && !learnOn) return null;

  const due = (overview.data?.due ?? 0) + (overview.data?.overdue ?? 0);
  const weak = overview.data?.weak ?? 0;
  const hasDue = reviewOn && due > 0;

  const title = !reviewOn
    ? t('Học một bộ thẻ mới')
    : hasDue
      ? t('{n} thẻ đến hạn ôn hôm nay', { n: due })
      : t('Hôm nay không còn thẻ nào đến hạn');
  const description = hasDue
    ? t('Ôn đúng ngày đến hạn là lúc trí nhớ được củng cố nhiều nhất. Mỗi thẻ chỉ mất vài giây.')
    : t('Chọn một bộ trong thư viện để học thêm từ mới, lịch ôn sẽ tự xếp cho các ngày sau.');
  const to = hasDue ? '/review' : learnOn ? '/learn' : '/review';
  const cta = hasDue ? t('Ôn ngay') : learnOn ? t('Học bộ mới') : t('Mở Ôn tập');

  return (
    <section className="library-hero flex flex-col gap-4 rounded-2xl border border-line-strong bg-brand-vivid p-5 text-on-accent shadow-card sm:flex-row sm:items-center">
      <HeroStack count={hasDue ? due : null} />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold">{reviewOn ? t('Ôn tập hôm nay') : t('Học')}</p>
        <h2 className="mt-0.5 text-xl font-bold leading-tight">{title}</h2>
        <p className="mt-1 text-sm">{description}</p>
      </div>
      <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
        <Link
          to={to}
          className="ui-press ui-button inline-flex items-center rounded-lg bg-content px-4 py-2.5 text-sm font-semibold text-surface hover:opacity-90"
        >
          {cta}
        </Link>
        {reviewOn && weak > 0 && <span className="text-xs">{t('{n} thẻ yếu cần ôn lại', { n: weak })}</span>}
      </div>
    </section>
  );
}

/** Hình hai tấm thẻ xếp lệch, kèm số thẻ đến hạn — vật thể nhận diện của băng. */
function HeroStack({ count }: { count: number | null }): JSX.Element {
  const t = useT();
  return (
    <div className="relative hidden h-20 w-28 shrink-0 sm:block" aria-hidden>
      <span className="absolute left-1 top-2 h-14 w-20 rotate-[-8deg] rounded-md border border-line-strong bg-surface shadow-card" />
      <span className="absolute left-6 top-1 flex h-14 w-20 rotate-[4deg] flex-col justify-center gap-1 rounded-md border border-line-strong bg-surface px-2 shadow-card">
        <span className="h-1.5 w-12 rounded-full bg-content/70" />
        <span className="h-1 w-9 rounded-full bg-content/30" />
        <span className="h-1 w-10 rounded-full bg-content/30" />
      </span>
      {count !== null && (
        <span className="absolute -bottom-1 right-0 flex h-9 min-w-9 items-center justify-center rounded-full border border-line-strong bg-surface px-1.5 text-xs font-bold tabular-nums text-content">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </div>
  );
}

/** Ô ngày hôm nay: số ngày to, tháng nhỏ — như tờ lịch bàn. */
function DateBadge(): JSX.Element {
  const locale = useLocale();
  const now = new Date();
  return (
    <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-line-strong bg-surface leading-none text-content">
      <span className="text-lg font-bold tabular-nums">{now.getDate()}</span>
      <span className="mt-0.5 text-[10px] text-content-muted">{now.toLocaleDateString(locale, { month: 'short' })}</span>
    </span>
  );
}

function ShortcutRow({
  badge,
  title,
  tag,
  description,
  action,
}: {
  badge: ReactNode;
  title: string;
  tag?: string;
  description: string;
  action: ReactNode;
}): JSX.Element {
  return (
    <section className="library-shortcut flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-sky-soft px-4 py-3 shadow-card sm:flex-nowrap">
      {badge}
      <div className="min-w-0 flex-1">
        <h2 className="flex flex-wrap items-center gap-2 font-bold text-content">
          {title}
          {tag && (
            <span className="rounded-full border border-line-strong bg-brand-vivid px-2 py-0.5 text-[11px] font-semibold text-on-accent">
              {tag}
            </span>
          )}
        </h2>
        <p className="mt-0.5 text-sm text-content-muted">{description}</p>
      </div>
      <div className="ml-auto shrink-0">{action}</div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Thanh lọc
// ---------------------------------------------------------------------------

function FilterBar({
  tab,
  onTab,
  filters,
  onChange,
}: {
  tab: Tab;
  onTab: (tab: Tab) => void;
  filters: Filters;
  onChange: (filters: Filters) => void;
}): JSX.Element {
  const t = useT();

  return (
    <div className="mb-4 mt-6 flex flex-wrap items-center gap-2">
      <div className="ui-segment flex gap-0.5 rounded-xl border border-line-strong bg-surface p-1" role="tablist" aria-label={t('Loại danh sách')}>
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => onTab(key)}
            className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors ${
              tab === key ? 'bg-content text-surface' : 'text-content-soft hover:bg-sunken'
            }`}
          >
            {t(label)}
          </button>
        ))}
      </div>

      <FilterSelect
        label={t('Trình độ')}
        value={filters.level}
        onChange={(level) => onChange({ ...filters, level: level as Filters['level'] })}
        options={Object.values(VocabLevel).map((level) => ({ value: level, label: t(VOCAB_LEVEL_LABELS[level]) }))}
      />
      <FilterSelect
        label={t('Trạng thái')}
        value={filters.progress}
        onChange={(progress) => onChange({ ...filters, progress: progress as Filters['progress'] })}
        options={Object.values(StudySetProgressFilter).map((value) => ({ value, label: t(PROGRESS_LABELS[value]) }))}
      />

      <label className="ui-control relative ml-auto flex w-full items-center rounded-xl border border-line-strong bg-surface sm:w-64">
        <span className="pointer-events-none flex h-full items-center pl-3 text-content-muted">
          <Search className="h-4 w-4" aria-hidden />
        </span>
        <input
          value={filters.search}
          onChange={(e) => onChange({ ...filters, search: e.target.value })}
          maxLength={STUDY_SET_SEARCH_MAX_LENGTH}
          placeholder={t('Tìm bộ thẻ…')}
          aria-label={t('Tìm bộ thẻ')}
          className="w-full bg-transparent px-2.5 py-2 text-sm text-content outline-none placeholder:text-content-muted"
        />
      </label>
    </div>
  );
}

/**
 * Hộp chọn dạng viên thuốc: nhãn cố định + giá trị đang chọn. Vẫn là `<select>` gốc
 * bên dưới — bàn phím, trình đọc màn hình và bộ chọn của điện thoại chạy sẵn.
 */
function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}): JSX.Element {
  const t = useT();
  return (
    <label className="ui-control relative inline-flex items-center gap-1 rounded-xl border border-line-strong bg-surface py-1.5 pl-3 pr-8 text-sm text-content-soft focus-within:ring-4 focus-within:ring-brand/15">
      <span>{label}:</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="cursor-pointer appearance-none bg-transparent font-semibold text-content outline-none"
      >
        <option value="">{t('Tất cả')}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-content-muted" aria-hidden />
    </label>
  );
}

/** Viên đếm ngay trên lưới: lọc xong còn bao nhiêu bộ. */
function CountChip({ children }: { children: ReactNode }): JSX.Element {
  return (
    <p className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-success-soft px-3 py-1 text-xs font-semibold tabular-nums text-success">
      {children}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Hai tab
// ---------------------------------------------------------------------------

function useDebounced(value: string, delay = 350): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function DiscoverTab({ filters }: { filters: Filters }): JSX.Element {
  const t = useT();
  const search = useDebounced(filters.search.trim());
  const [page, setPage] = useState(1);

  // Đổi bộ lọc thì về trang 1 — đứng ở trang 4 của kết quả cũ là trang trống
  useEffect(() => setPage(1), [search, filters.level, filters.progress]);

  const sets = useStudySetSearch({
    page,
    search: search || undefined,
    level: filters.level || undefined,
    progress: filters.progress || undefined,
  });
  const totalPages = sets.data ? Math.max(1, Math.ceil(sets.data.total / sets.data.pageSize)) : 1;
  const filtered = Boolean(search || filters.level || filters.progress);

  return (
    <section>
      {sets.isLoading && <SkeletonList rows={3} />}
      {sets.isError && <ErrorMessage>{getErrorMessage(sets.error)}</ErrorMessage>}

      {sets.data && sets.data.items.length === 0 && (
        <EmptyState
          icon={Library}
          title={filtered ? t('Không tìm thấy bộ thẻ nào') : t('Chưa có bộ thẻ công khai nào')}
          description={filtered ? t('Thử từ khoá hoặc bộ lọc khác, hoặc tự tạo một bộ thẻ.') : undefined}
        />
      )}

      {sets.data && sets.data.items.length > 0 && (
        <>
          <CountChip>{t('{n} bộ thẻ', { n: sets.data.total })}</CountChip>
          {/* Tiêu đề chỉ cho trình đọc màn hình: tên bộ thẻ là h3, thiếu h2 thì cây tiêu đề
              nhảy cấp. Trên màn hình thanh tab đã nói rõ đang xem danh sách nào. */}
          <h2 className="sr-only">{t('Bộ thẻ công khai')}</h2>
          <SetGrid sets={sets.data.items} />

          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
                {t('Trước')}
              </Button>
              <span className="text-sm tabular-nums text-on-page-muted">
                {t('Trang {page} / {total}', { page, total: totalPages })}
              </span>
              <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                {t('Sau')}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function MineTab({
  sets,
  loading,
  error,
  filters,
  onClear,
  onCreate,
  onImport,
}: {
  sets: StudySetSummary[] | undefined;
  loading: boolean;
  error: string | null;
  filters: Filters;
  onClear: () => void;
  onCreate: () => void;
  onImport: () => void;
}): JSX.Element {
  const t = useT();

  const visible = useMemo(() => {
    const needle = filters.search.trim().toLowerCase();
    return (sets ?? []).filter((set) => {
      if (filters.level && set.level !== filters.level) return false;
      if (filters.progress && setProgressState(set)?.toUpperCase() !== filters.progress) return false;
      if (!needle) return true;
      return `${set.name} ${set.description ?? ''}`.toLowerCase().includes(needle);
    });
  }, [sets, filters]);

  if (loading) return <SkeletonList rows={3} />;
  if (error) return <ErrorMessage>{error}</ErrorMessage>;

  if (!sets || sets.length === 0) {
    return (
      <EmptyState
        icon={FolderOpen}
        title={t('Bạn chưa tạo bộ thẻ nào')}
        description={t('Tạo bộ thẻ riêng để học đúng những từ bạn cần.')}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="secondary" icon={FileSpreadsheet} onClick={onImport}>
              {t('Nhập từ file')}
            </Button>
            <Button icon={Plus} onClick={onCreate}>
              {t('Tạo bộ thẻ')}
            </Button>
          </div>
        }
      />
    );
  }

  const done = sets.filter((set) => setProgressState(set) === 'done').length;

  return (
    <>
      <CountChip>{t('Đã học hết {done} / {total} bộ', { done, total: sets.length })}</CountChip>
      <h2 className="sr-only">{t('Bộ thẻ của tôi')}</h2>
      {visible.length === 0 ? (
        <EmptyState
          icon={Search}
          title={t('Không có bộ nào khớp bộ lọc')}
          action={
            <Button variant="secondary" onClick={onClear}>
              {t('Bỏ lọc')}
            </Button>
          }
        />
      ) : (
        <SetGrid sets={visible} />
      )}
    </>
  );
}

function SetGrid({ sets }: { sets: StudySetSummary[] }): JSX.Element {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {sets.map((set) => (
        <StudySetCard key={set.id} set={set} />
      ))}
    </div>
  );
}

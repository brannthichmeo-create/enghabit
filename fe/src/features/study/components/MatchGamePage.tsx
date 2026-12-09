import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Library, Play, Puzzle, Timer, User } from 'lucide-react';
import {
  MATCH_DURATIONS,
  MATCH_DURATION_DEFAULT,
  MATCH_MIN_PAIRS,
  type MatchDeck,
  type MatchDuration,
  type StudySetSummary,
} from '@enghabit/shared';
import { getErrorMessage } from '../../../shared/lib/api-client';
import { Button, Card, EmptyState, ErrorMessage, PageHeader, Skeleton, SkeletonList } from '../../../shared/components/ui';
import { useBreadcrumbTail } from '../../../shared/components/Breadcrumb';
import { useT } from '../../../shared/i18n/language';
import { useMyStudySets, useStudySet, useStudySetSearch } from '../../library/library.hooks';
import { StudySetCard } from '../../library/components/StudySetCard';
import { useLoadMatchDeck } from '../study.hooks';
import { MatchGame } from './MatchGame';

/**
 * Màn Nối từ: chọn bộ thẻ → chọn giới hạn thời gian → chơi → kết quả.
 *
 * Bộ thẻ nằm trên URL (`/review/match?set=12`) để trang chi tiết bộ thẻ dẫn thẳng vào đây
 * và tải lại trang vẫn đứng đúng bộ. Lượt chơi thì KHÔNG nằm trên URL: trò chơi không lưu
 * gì, tải lại là bắt đầu lại.
 */
export function MatchGamePage(): JSX.Element {
  const [params, setParams] = useSearchParams();
  const setId = Number(params.get('set'));

  if (Number.isInteger(setId) && setId > 0) {
    return <MatchSet key={setId} setId={setId} onChangeSet={() => setParams({})} />;
  }
  return <SetPicker onPick={(id) => setParams({ set: String(id) })} />;
}

// ---------------------------------------------------------------------------
// Chọn bộ thẻ
// ---------------------------------------------------------------------------

type PickerTab = 'explore' | 'mine';

const PICKER_TABS: { key: PickerTab; label: string; icon: typeof Library }[] = [
  { key: 'explore', label: 'Khám phá', icon: Library },
  { key: 'mine', label: 'Bộ thẻ của tôi', icon: User },
];

function SetPicker({ onPick }: { onPick: (setId: number) => void }): JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const [tab, setTab] = useState<PickerTab>('explore');

  return (
    <div>
      <PageHeader
        title={t('Nối từ')}
        description={t('Chạm một từ rồi chạm nghĩa của nó để dọn sạch bàn trước khi hết giờ')}
        action={
          <Button variant="secondary" icon={ArrowLeft} onClick={() => navigate('/review')}>
            {t('Về Ôn tập')}
          </Button>
        }
      />

      <div className="mb-4 flex gap-1 rounded-lg bg-sunken p-1" role="tablist" aria-label={t('Chọn bộ thẻ')}>
        {PICKER_TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`flex items-center gap-1.5 rounded-md px-4 py-1.5 text-sm transition ${
              tab === key ? 'bg-surface font-medium text-content shadow-sm' : 'text-content-soft'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {t(label)}
          </button>
        ))}
      </div>

      {tab === 'explore' ? <ExploreSets onPick={onPick} /> : <MySets onPick={onPick} />}
    </div>
  );
}

function ExploreSets({ onPick }: { onPick: (setId: number) => void }): JSX.Element {
  const t = useT();
  const [page, setPage] = useState(1);
  const sets = useStudySetSearch({ page });

  if (sets.isLoading) return <SkeletonList rows={3} />;
  if (sets.isError || !sets.data) return <ErrorMessage>{getErrorMessage(sets.error)}</ErrorMessage>;

  const totalPages = Math.max(1, Math.ceil(sets.data.total / sets.data.pageSize));

  return (
    <>
      <SetGrid sets={sets.data.items} onPick={onPick} />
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
  );
}

function MySets({ onPick }: { onPick: (setId: number) => void }): JSX.Element {
  const mine = useMyStudySets();

  if (mine.isLoading) return <SkeletonList rows={3} />;
  if (mine.isError || !mine.data) return <ErrorMessage>{getErrorMessage(mine.error)}</ErrorMessage>;

  return <SetGrid sets={mine.data} onPick={onPick} />;
}

/** Chỉ hiện bộ đủ thẻ để chơi — bộ thiếu thẻ mà vẫn cho chọn thì bấm vào chỉ nhận lời từ chối. */
function SetGrid({ sets, onPick }: { sets: StudySetSummary[]; onPick: (setId: number) => void }): JSX.Element {
  const t = useT();
  const playable = sets.filter((set) => set.cardCount >= MATCH_MIN_PAIRS);

  if (playable.length === 0) {
    return (
      <EmptyState
        icon={Puzzle}
        title={t('Chưa có bộ thẻ nào chơi được')}
        description={t('Cần một bộ có ít nhất {n} thẻ. Mở Thư viện để tìm hoặc tự tạo bộ thẻ.', { n: MATCH_MIN_PAIRS })}
      />
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {playable.map((set) => (
        <StudySetCard key={set.id} set={set} onSelect={() => onPick(set.id)} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Một bộ thẻ: chuẩn bị → chơi
// ---------------------------------------------------------------------------

function MatchSet({ setId, onChangeSet }: { setId: number; onChangeSet: () => void }): JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const set = useStudySet(setId);
  const load = useLoadMatchDeck();
  const [duration, setDuration] = useState<MatchDuration>(MATCH_DURATION_DEFAULT);
  const [game, setGame] = useState<{ deck: MatchDeck; key: number } | null>(null);

  useBreadcrumbTail(set.data?.name ?? null);

  // Mỗi lượt xin một bộ cặp mới để thứ tự và các cặp được chọn khác lần trước.
  const start = (): void => {
    load.mutate(setId, {
      onSuccess: (deck) => setGame({ deck, key: Date.now() }),
      // "Chơi lại" lỗi (bộ vừa chuyển riêng tư, mất mạng): về màn chuẩn bị để thấy lỗi.
      onError: () => setGame(null),
    });
  };

  if (game) {
    return (
      <MatchGame
        key={game.key}
        deck={game.deck}
        durationSec={duration}
        onRestart={start}
        onChangeSet={onChangeSet}
        onExit={() => setGame(null)}
      />
    );
  }

  if (set.isLoading) return <SkeletonList rows={2} />;

  if (set.isError || !set.data) {
    return (
      <EmptyState
        icon={Library}
        title={t('Không mở được bộ thẻ này')}
        description={t('Bộ thẻ không tồn tại, đã chuyển sang riêng tư hoặc đang bị chặn.')}
        action={
          <Button variant="secondary" icon={ArrowLeft} onClick={onChangeSet}>
            {t('Chọn bộ khác')}
          </Button>
        }
      />
    );
  }

  const tooSmall = set.data.cardCount < MATCH_MIN_PAIRS;

  return (
    <div>
      <PageHeader
        title={t('Nối từ: {name}', { name: set.data.name })}
        description={t('{n} thẻ · chọn thời gian cho mỗi lượt chơi', { n: set.data.cardCount })}
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={ArrowLeft} onClick={onChangeSet}>
              {t('Đổi bộ thẻ')}
            </Button>
            <Button variant="ghost" onClick={() => navigate('/review')}>
              {t('Về Ôn tập')}
            </Button>
          </div>
        }
      />

      {tooSmall ? (
        <EmptyState
          icon={Puzzle}
          title={t('Bộ thẻ này chưa đủ thẻ để chơi')}
          description={t('Cần ít nhất {n} thẻ.', { n: MATCH_MIN_PAIRS })}
        />
      ) : load.isPending ? (
        <Skeleton className="h-[220px] w-full" />
      ) : (
        <Card>
          <h2 className="flex items-center gap-2 font-semibold text-content">
            <Timer className="h-4 w-4 text-content-muted" aria-hidden />
            {t('Thời gian mỗi lượt')}
          </h2>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={t('Thời gian mỗi lượt')}>
            {MATCH_DURATIONS.map((seconds) => {
              const selected = duration === seconds;
              return (
                <button
                  key={seconds}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setDuration(seconds)}
                  className={`min-w-[84px] rounded-xl border-2 px-4 py-2 text-sm font-semibold tabular-nums transition-colors ${
                    selected ? 'border-brand bg-brand-soft text-brand-strong' : 'border-line text-content hover:border-line-strong'
                  }`}
                >
                  {t('{s} giây', { s: seconds })}
                </button>
              );
            })}
          </div>

          <ul className="mt-4 space-y-1 text-sm text-content-soft">
            <li>{t('Nối đúng: cặp thẻ sáng xanh rồi biến mất, bạn được cộng điểm. Nối đúng liên tiếp được thưởng thêm.')}</li>
            <li>{t('Nối sai: hai thẻ nháy đỏ, điểm giữ nguyên.')}</li>
            <li>{t('Bấm Tạm dừng (hoặc phím P) để dừng đồng hồ và suy nghĩ.')}</li>
            <li>{t('Trò chơi không ảnh hưởng lịch ôn và chuỗi ngày học.')}</li>
          </ul>

          {load.isError && (
            <div className="mt-3">
              <ErrorMessage>{getErrorMessage(load.error)}</ErrorMessage>
            </div>
          )}

          <Button className="mt-5 w-full sm:w-auto" icon={Play} onClick={start}>
            {t('Bắt đầu chơi')}
          </Button>
        </Card>
      )}
    </div>
  );
}

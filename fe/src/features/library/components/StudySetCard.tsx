import { Link } from 'react-router-dom';
import { Ban, Globe, Layers, Lock } from 'lucide-react';
import { StudySetVisibility, type StudySetSummary } from '@enghabit/shared';
import { Badge, Card } from '../../../shared/components/ui';
import { VOCAB_LEVEL_LABELS } from '../../../shared/lib/labels';
import { useT, type TranslateFn } from '../../../shared/i18n/language';
import { useAuthedImageSrc } from '../../../shared/lib/authed-image';
import { COVER_FRAME_CLASS, CoverImage, SystemSetCoverArt } from './SetCover';

/** Tên tác giả hiển thị. Bộ của quản trị viên hiện "Hệ thống", không lộ tên tài khoản quản trị. */
export function authorLabel(set: Pick<StudySetSummary, 'author'>, t: TranslateFn): string {
  if (set.author.isSystem) return t('Hệ thống');
  return set.author.name ?? t('Người dùng');
}

/** Ba trạng thái tiến độ của người xem với một bộ — cùng định nghĩa với bộ lọc ở BE. */
export type SetProgressState = 'new' | 'learning' | 'done';

export function setProgressState(set: Pick<StudySetSummary, 'learnedCount' | 'cardCount'>): SetProgressState | null {
  if (set.learnedCount === null) return null;
  if (set.learnedCount === 0) return 'new';
  return set.learnedCount >= set.cardCount ? 'done' : 'learning';
}

/**
 * Thẻ xem trước một bộ thẻ: ảnh xem trước dựng từ vài từ đầu bộ, trình độ, tên, tác giả
 * và tiến độ của chính người xem.
 *
 * Mặc định là liên kết tới trang chi tiết ở Thư viện; truyền `to` để dẫn tới trang khác
 * (màn Nội dung học tập của quản trị viên), hoặc `onSelect` để dùng làm lựa chọn (vd chọn
 * bộ để học) mà không rời trang.
 */
export function StudySetCard({
  set,
  onSelect,
  to,
}: {
  set: StudySetSummary;
  onSelect?: () => void;
  to?: string;
}): JSX.Element {
  const t = useT();

  const body = (
    <Card interactive className="flex h-full flex-col overflow-hidden !p-0">
      <SetCoverOrPreview set={set} />

      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="brand">{t(VOCAB_LEVEL_LABELS[set.level])}</Badge>
          {set.isOwner &&
            (set.visibility === StudySetVisibility.PUBLIC ? (
              <Badge tone="green" icon={Globe}>
                {t('Công khai')}
              </Badge>
            ) : (
              <Badge icon={Lock}>{t('Riêng tư')}</Badge>
            ))}
          {set.block && (
            <Badge tone="red" icon={Ban}>
              {t('Đang bị chặn')}
            </Badge>
          )}
        </div>

        <h3 className="mt-2 line-clamp-2 font-semibold leading-snug text-content">{set.name}</h3>
        {set.description && <p className="mt-1 line-clamp-2 text-xs text-content-muted">{set.description}</p>}

        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <span className="min-w-0 flex-1 text-xs text-content-muted">
            <span className="block truncate">{t('Tác giả: {name}', { name: authorLabel(set, t) })}</span>
            <span className="tabular-nums">{t('{n} thẻ', { n: set.cardCount })}</span>
          </span>
          <ProgressPill set={set} />
        </div>
      </div>
    </Card>
  );

  if (onSelect) {
    return (
      <button type="button" onClick={onSelect} className="block h-full w-full text-left">
        {body}
      </button>
    );
  }

  return (
    <Link to={to ?? `/library/${set.id}`} className="block h-full">
      {body}
    </Link>
  );
}

/**
 * Đầu thẻ: ảnh bìa do tác giả tải lên, cắt theo vùng "Màn danh sách"; chưa có ảnh (hoặc
 * đang tải, tải lỗi) thì bộ "Hệ thống" vẽ bìa logo mặc định, bộ người học vẽ ảnh xem trước
 * từ chữ. Cùng khung 5:2 ở cả hai trường hợp để
 * lưới thẻ không nhảy khi ảnh về.
 */
function SetCoverOrPreview({ set }: { set: StudySetSummary }): JSX.Element {
  const src = useAuthedImageSrc(set.coverUrl);
  if (src) {
    return (
      <div className={`relative shrink-0 overflow-hidden border-b border-line bg-sunken ${COVER_FRAME_CLASS.card}`}>
        <CoverImage src={src} crop={set.coverCrop?.card ?? null} />
      </div>
    );
  }
  if (set.author.isSystem) {
    return (
      <div className={`relative shrink-0 overflow-hidden border-b border-line ${COVER_FRAME_CLASS.card}`}>
        <SystemSetCoverArt />
      </div>
    );
  }
  return <SetPreview words={set.previewWords} cardCount={set.cardCount} />;
}

/**
 * Ảnh xem trước: một chồng thẻ, thẻ trên cùng mang từ đầu tiên của bộ, hai từ kế tiếp in
 * mờ bên dưới. Dựng bằng chữ thật của bộ nên người học nhìn là biết bộ dạy gì — dùng khi
 * tác giả chưa tải ảnh bìa.
 */
function SetPreview({ words, cardCount }: { words: string[]; cardCount: number }): JSX.Element {
  const [first, ...rest] = words;

  return (
    <div
      className={`set-preview relative flex shrink-0 items-center justify-center overflow-hidden border-b border-line bg-sunken ${COVER_FRAME_CLASS.card}`}
    >
      {first ? (
        <div className="relative w-[72%] max-w-[200px]">
          {cardCount > 1 && (
            <span className="absolute inset-0 rotate-[-5deg] rounded-lg border border-line bg-surface shadow-card" aria-hidden />
          )}
          <div className="relative rounded-lg border border-line-strong bg-surface px-3 py-2.5 shadow-card">
            <p className="truncate text-center text-sm font-bold text-content">{first}</p>
            {rest.length > 0 && (
              <p className="mt-1 truncate text-center text-[11px] text-content-muted">{rest.join(', ')}</p>
            )}
          </div>
        </div>
      ) : (
        <Layers className="h-8 w-8 text-content-muted" aria-hidden />
      )}
    </div>
  );
}

/** Nhãn và màu của ba mức độ học — cùng chữ với bộ lọc Trạng thái ở LibraryPage. */
const PROGRESS_LABELS: Record<SetProgressState, string> = {
  new: 'Chưa học',
  learning: 'Đang học',
  done: 'Đã học',
};

const PROGRESS_TONES: Record<SetProgressState, 'slate' | 'brand' | 'green'> = {
  new: 'slate',
  learning: 'brand',
  done: 'green',
};

/**
 * Mức độ học của người xem với bộ này. `shrink-0` + `whitespace-nowrap`: nhãn luôn nằm
 * gọn một dòng, phần tác giả bên trái tự cắt chữ nhường chỗ. Số thẻ đã học nằm trong
 * `title` để rê chuột vẫn xem được.
 */
function ProgressPill({ set }: { set: StudySetSummary }): JSX.Element | null {
  const t = useT();
  const state = setProgressState(set);
  if (state === null) return null;

  return (
    <span
      className="shrink-0 whitespace-nowrap"
      title={t('Đã học {n}/{total}', { n: set.learnedCount ?? 0, total: set.cardCount })}
    >
      <Badge tone={PROGRESS_TONES[state]}>{t(PROGRESS_LABELS[state])}</Badge>
    </span>
  );
}

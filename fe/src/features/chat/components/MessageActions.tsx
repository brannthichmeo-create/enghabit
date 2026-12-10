import { useEffect, useRef } from 'react';
import { EllipsisVertical, EyeOff, SmilePlus, Undo2 } from 'lucide-react';
import {
  CHAT_REACTIONS,
  CHAT_REACTION_EMOJI,
  type ChatReaction,
  type ChatReactionKey,
} from '@enghabit/shared';
import { useT } from '../../../shared/i18n/language';

/** Tên đọc được của từng cảm xúc — dữ liệu bảng, dịch ở chỗ hiển thị. */
const REACTION_LABELS: Record<ChatReactionKey, string> = {
  love: 'Yêu thích',
  haha: 'Haha',
  wow: 'Wow',
  sad: 'Buồn',
  angry: 'Phẫn nộ',
  like: 'Thích',
};

export type MessagePopover = 'react' | 'menu' | null;

/**
 * Nút thao tác cạnh bong bóng, như Messenger: thả cảm xúc và "xem thêm" (thu hồi, gỡ ở phía
 * bạn). Ẩn tới khi rê chuột, chạm hoặc dùng bàn phím vào tin (`group/msg` ở dòng tin); đang
 * mở bảng nào thì luôn hiện.
 */
export function MessageActions({
  mine,
  open,
  onOpenChange,
  myReaction,
  canReact,
  canUnsend,
  onReact,
  onUnsend,
  onHide,
}: {
  mine: boolean;
  open: MessagePopover;
  onOpenChange: (open: MessagePopover) => void;
  myReaction: ChatReactionKey | null;
  canReact: boolean;
  canUnsend: boolean;
  onReact: (reaction: ChatReactionKey | null) => void;
  onUnsend: () => void;
  onHide: () => void;
}): JSX.Element {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent): void => {
      if (!root.current?.contains(event.target as Node)) onOpenChange(null);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onOpenChange(null);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onOpenChange]);

  // Bảng mở về phía GIỮA khung chat: tin của mình nằm bên phải nên bảng mở sang trái.
  const anchor = mine ? 'right-0' : 'left-0';
  const iconButton =
    'flex h-7 w-7 items-center justify-center rounded-full text-content-muted hover:bg-sunken hover:text-content';

  return (
    <div
      ref={root}
      className={`relative flex shrink-0 items-center transition-opacity ${mine ? 'flex-row-reverse' : ''} ${
        open
          ? 'opacity-100'
          : 'opacity-0 group-focus-within/msg:opacity-100 group-hover/msg:opacity-100'
      }`}
    >
      {canReact && (
        <button
          type="button"
          onClick={() => onOpenChange(open === 'react' ? null : 'react')}
          aria-haspopup="true"
          aria-expanded={open === 'react'}
          aria-label={t('Bày tỏ cảm xúc')}
          title={t('Bày tỏ cảm xúc')}
          className={iconButton}
        >
          <SmilePlus className="h-4 w-4" aria-hidden />
        </button>
      )}
      <button
        type="button"
        onClick={() => onOpenChange(open === 'menu' ? null : 'menu')}
        aria-haspopup="menu"
        aria-expanded={open === 'menu'}
        aria-label={t('Thao tác khác với tin nhắn')}
        title={t('Xem thêm')}
        className={iconButton}
      >
        <EllipsisVertical className="h-4 w-4" aria-hidden />
      </button>

      {open === 'react' && canReact && (
        <ReactionPicker
          className={`absolute bottom-full z-20 mb-1 ${anchor}`}
          current={myReaction}
          onPick={(reaction) => {
            onOpenChange(null);
            // Bấm lại đúng cảm xúc đang có là gỡ, như Messenger.
            onReact(reaction === myReaction ? null : reaction);
          }}
        />
      )}

      {open === 'menu' && (
        <div
          role="menu"
          className={`absolute bottom-full z-20 mb-1 min-w-44 rounded-lg border border-line bg-surface p-1 shadow-card surface-solid ${anchor}`}
        >
          {canUnsend && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onOpenChange(null);
                onUnsend();
              }}
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-danger hover:bg-sunken"
            >
              <Undo2 className="h-4 w-4" aria-hidden />
              {t('Thu hồi')}
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onOpenChange(null);
              onHide();
            }}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-content hover:bg-sunken"
          >
            <EyeOff className="h-4 w-4" aria-hidden />
            {t('Gỡ ở phía bạn')}
          </button>
        </div>
      )}
    </div>
  );
}

function ReactionPicker({
  className,
  current,
  onPick,
}: {
  className: string;
  current: ChatReactionKey | null;
  onPick: (reaction: ChatReactionKey) => void;
}): JSX.Element {
  const t = useT();
  return (
    <div
      role="group"
      aria-label={t('Chọn cảm xúc')}
      className={`flex items-center gap-0.5 rounded-full border border-line bg-surface p-1 shadow-card surface-solid ${className}`}
    >
      {CHAT_REACTIONS.map((reaction) => (
        <button
          key={reaction}
          type="button"
          onClick={() => onPick(reaction)}
          aria-pressed={current === reaction}
          aria-label={t(REACTION_LABELS[reaction])}
          title={t(REACTION_LABELS[reaction])}
          className={`flex h-9 w-9 items-center justify-center rounded-full text-xl leading-none transition-transform motion-safe:hover:scale-125 ${
            current === reaction ? 'bg-brand-soft' : 'hover:bg-sunken'
          }`}
        >
          <span aria-hidden>{CHAT_REACTION_EMOJI[reaction]}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Viên cảm xúc dưới góc bong bóng. Bấm vào mở bảng chọn — ở đó cảm xúc của mình được tô
 * và bấm lại là gỡ. Ai thả gì nằm ở `title`/`aria-label`: cuộc 1-1 chỉ có hai người.
 */
export function ReactionPill({
  reactions,
  me,
  peerName,
  mine,
  onClick,
}: {
  reactions: ChatReaction[];
  me: number;
  peerName: string;
  mine: boolean;
  onClick?: () => void;
}): JSX.Element {
  const t = useT();
  const kinds = [...new Set(reactions.map((item) => item.reaction))];
  const who = reactions
    .map((item) =>
      t('{name}: {emoji}', {
        name: item.userId === me ? t('Bạn') : peerName,
        emoji: CHAT_REACTION_EMOJI[item.reaction],
      }),
    )
    .join(' · ');

  const body = (
    <>
      {kinds.map((kind) => (
        <span key={kind} aria-hidden className="text-sm leading-none">
          {CHAT_REACTION_EMOJI[kind]}
        </span>
      ))}
      {reactions.length > 1 && (
        <span className="ml-0.5 text-[11px] font-medium text-content-muted">
          {reactions.length}
        </span>
      )}
    </>
  );
  // Kéo lên đè mép dưới bong bóng, lệch vào trong như Messenger.
  const className = `relative z-[1] -mt-2.5 inline-flex items-center gap-0.5 rounded-full border border-line bg-surface px-1.5 py-0.5 shadow-card surface-solid ${
    mine ? 'mr-2 self-end' : 'ml-2 self-start'
  }`;

  return onClick ? (
    <button type="button" onClick={onClick} title={who} aria-label={who} className={className}>
      {body}
    </button>
  ) : (
    <span role="img" title={who} aria-label={who} className={className}>
      {body}
    </span>
  );
}

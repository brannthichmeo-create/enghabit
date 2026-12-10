import {
  useEffect,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  Check,
  ChevronDown,
  FileText,
  Flame,
  Image as ImageIcon,
  Images,
  Palette,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import {
  CHAT_BACKGROUNDS,
  CHAT_SHARED_FILE_KINDS,
  type ChatBackground,
  type ChatSharedFileKind,
  type ChatThreadInfo,
} from '@enghabit/shared';
import { useConfirm } from '../../../shared/components/ConfirmDialog';
import { useToast } from '../../../shared/components/Toast';
import { Skeleton } from '../../../shared/components/ui';
import { useLocale, useT } from '../../../shared/i18n/language';
import { getErrorMessage } from '../../../shared/lib/api-client';
import { timeAgo } from '../../notifications/components/notification-display';
import { useFriendProfile } from '../../friends/friends.hooks';
import { CHAT_BACKGROUND_STYLES } from '../chat.backgrounds';
import {
  useChatLive,
  useClearConversation,
  useIsOnline,
  useSetBackground,
  useSharedFiles,
} from '../chat.hooks';
import { ChatFile, ChatImage } from './ChatAttachments';
import { PeerAvatar } from './PeerAvatar';

type Section = 'background' | 'files' | null;

/**
 * Bảng thông tin cuộc trò chuyện — cột bên phải, mở bằng nút "…" ở đầu khung chat, như
 * Messenger. Ba phần: người bạn là ai, tuỳ chỉnh (đổi nền) và ảnh/tệp đã gửi, thao tác với
 * cuộc trò chuyện.
 *
 * Màn hình rộng (`xl`) nó là một cột cạnh khung chat; hẹp hơn thì phủ lên khung chat, nên
 * có nút đóng và Esc. Cố ý không phải hộp thoại chặn cả trang: vẫn phải nhìn được tin nhắn
 * trong lúc thử nền mới.
 */
export function ChatInfoPanel({
  id,
  peerId,
  thread,
  onClose,
  onOpenProfile,
}: {
  id: string;
  peerId: number;
  thread: ChatThreadInfo;
  onClose: () => void;
  onOpenProfile: () => void;
}): JSX.Element {
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const { peer } = thread;
  const online = useIsOnline(peer);
  const typing = useChatLive((state) => state.typing[peerId] ?? false);
  const profile = useFriendProfile(peer.publicId);
  const [open, setOpen] = useState<Section>(null);
  const [fileKind, setFileKind] = useState<ChatSharedFileKind>('image');
  // Chỉ tab đang mở mới tải — tab kia tải khi được chọn, rồi nằm sẵn trong cache.
  const files = useSharedFiles(peerId, fileKind, open === 'files');
  const setBackground = useSetBackground(peerId, queryClient);
  const clear = useClearConversation(peerId, queryClient);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      // Esc của hộp thoại đang mở phía trên (xác nhận xoá, hồ sơ) là của hộp thoại đó.
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"]')) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const status = typing
    ? t('Đang soạn tin…')
    : online
      ? t('Đang hoạt động')
      : peer.lastActiveAt
        ? t('Hoạt động {ago}', { ago: timeAgo(peer.lastActiveAt, t, locale) })
        : t('Chưa có hoạt động gần đây');

  const chooseBackground = (background: ChatBackground): void => {
    if (background === thread.background) return;
    setBackground.mutate(background, { onError: (error) => toast.error(getErrorMessage(error)) });
  };

  const clearConversation = async (): Promise<void> => {
    const accepted = await confirm({
      title: t('Xoá cuộc trò chuyện với {name}?', { name: peer.name }),
      message: t(
        'Toàn bộ tin nhắn hiện có sẽ bị xoá khỏi phía bạn và không khôi phục được. {name} vẫn giữ nguyên lịch sử của họ.',
        {
          name: peer.name,
        },
      ),
      confirmLabel: t('Xoá cuộc trò chuyện'),
      tone: 'danger',
    });
    if (!accepted) return;
    clear.mutate(undefined, {
      onSuccess: () => toast.success(t('Đã xoá cuộc trò chuyện')),
      onError: (error) => toast.error(getErrorMessage(error)),
    });
  };

  return (
    <aside
      id={id}
      aria-label={t('Thông tin cuộc trò chuyện')}
      className="absolute inset-y-0 right-0 z-10 flex w-full flex-col border-l border-line bg-surface surface-solid shadow-xl sm:w-80 xl:static xl:z-auto xl:shadow-none"
    >
      <div className="flex items-center justify-between px-4 pb-1 pt-3">
        <h2 className="text-sm font-semibold text-content">{t('Thông tin cuộc trò chuyện')}</h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full p-1.5 text-content-muted hover:bg-sunken hover:text-content"
          aria-label={t('Đóng thông tin cuộc trò chuyện')}
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-4">
        {/* Người bạn */}
        <div className="flex flex-col items-center px-2 pb-4 pt-3 text-center">
          <PeerAvatar peer={peer} size="lg" />
          <p className="mt-2 text-base font-semibold text-content">{peer.name}</p>
          <p className={`text-xs ${online || typing ? 'text-success' : 'text-content-muted'}`}>
            {status}
          </p>

          {profile.isLoading && <Skeleton className="mt-3 h-14 w-full" />}
          {profile.data && (
            <dl className="mt-3 grid w-full grid-cols-2 gap-2 text-left">
              <Stat
                icon={<Sparkles className="h-3.5 w-3.5" aria-hidden />}
                label={t('Cấp độ')}
                value={t('Cấp {n}', { n: profile.data.level })}
              />
              <Stat
                icon={<Flame className="h-3.5 w-3.5" aria-hidden />}
                label={t('Chuỗi ngày học')}
                value={t('{n} ngày', { n: profile.data.currentStreak })}
              />
              <div className="col-span-2">
                <Stat
                  icon={<CalendarDays className="h-3.5 w-3.5" aria-hidden />}
                  label={t('Tham gia')}
                  value={new Date(profile.data.createdAt).toLocaleDateString(locale)}
                />
              </div>
            </dl>
          )}

          <button
            type="button"
            onClick={onOpenProfile}
            className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-sunken px-3.5 py-1.5 text-xs font-medium text-content hover:bg-brand-soft hover:text-brand-strong"
          >
            <UserRound className="h-3.5 w-3.5" aria-hidden />
            {t('Xem trang cá nhân')}
          </button>
        </div>

        {/* Tuỳ chỉnh */}
        <SectionToggle
          icon={<Palette className="h-4 w-4" aria-hidden />}
          label={t('Đổi nền')}
          open={open === 'background'}
          onToggle={() => setOpen(open === 'background' ? null : 'background')}
        />
        {open === 'background' && (
          <div className="px-2 pb-3 pt-1">
            {thread.canSend ? (
              <>
                <div
                  role="radiogroup"
                  aria-label={t('Nền khung chat')}
                  className="grid grid-cols-4 gap-2"
                >
                  {CHAT_BACKGROUNDS.map((key) => {
                    const style = CHAT_BACKGROUND_STYLES[key];
                    const selected = thread.background === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={t(style.label)}
                        title={t(style.label)}
                        onClick={() => chooseBackground(key)}
                        className={`relative aspect-square rounded-lg border-2 transition-colors ${style.className} ${
                          selected
                            ? 'border-brand-strong'
                            : 'border-line hover:border-content-muted'
                        }`}
                      >
                        {selected && (
                          <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand-strong text-on-fill">
                            <Check className="h-3 w-3" aria-hidden />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-content-muted">
                  {t('Nền mới hiện cho cả bạn và {name}.', { name: peer.name })}
                </p>
              </>
            ) : (
              <p className="text-xs text-content-muted">
                {t('Chỉ đổi được nền khi hai bạn còn là bạn bè.')}
              </p>
            )}
          </div>
        )}

        <SectionToggle
          icon={<Images className="h-4 w-4" aria-hidden />}
          label={t('Ảnh và tệp')}
          open={open === 'files'}
          onToggle={() => setOpen(open === 'files' ? null : 'files')}
        />
        {open === 'files' && (
          <div className="px-2 pb-3 pt-1">
            <FileKindTabs panelId={id} value={fileKind} onChange={setFileKind} />
            <div
              role="tabpanel"
              id={`${id}-files-panel`}
              aria-labelledby={`${id}-files-tab-${fileKind}`}
              className="mt-2"
            >
              {files.isLoading &&
                (fileKind === 'image' ? (
                  <div className="grid grid-cols-3 gap-1.5">
                    {[0, 1, 2].map((key) => (
                      <Skeleton key={key} className="aspect-square w-full" />
                    ))}
                  </div>
                ) : (
                  <Skeleton className="h-14 w-full" />
                ))}
              {files.isError && (
                <p className="text-xs text-danger">{getErrorMessage(files.error)}</p>
              )}
              {files.data && files.data.length === 0 && (
                <p className="py-2 text-center text-xs text-content-muted">
                  {fileKind === 'image'
                    ? t('Chưa có ảnh nào trong cuộc trò chuyện.')
                    : t('Chưa có tệp nào trong cuộc trò chuyện.')}
                </p>
              )}
              {files.data &&
                files.data.length > 0 &&
                (fileKind === 'image' ? (
                  <ul className="grid grid-cols-3 gap-1.5">
                    {files.data.map((file) => (
                      <li key={file.id}>
                        <ChatImage attachment={file} single={false} thumb />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className="space-y-1.5">
                    {files.data.map((file) => (
                      <li key={file.id}>
                        <ChatFile attachment={file} />
                      </li>
                    ))}
                  </ul>
                ))}
            </div>
          </div>
        )}

        {/* Thao tác */}
        <p className="mb-1 mt-4 px-2 text-xs font-semibold uppercase tracking-wider text-content-muted">
          {t('Thao tác')}
        </p>
        <button
          type="button"
          onClick={() => void clearConversation()}
          disabled={clear.isPending}
          className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left text-sm font-medium text-danger hover:bg-danger-soft disabled:opacity-50"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-danger-soft">
            <Trash2 className="h-4 w-4" aria-hidden />
          </span>
          {t('Xoá cuộc trò chuyện')}
        </button>
      </div>
    </aside>
  );
}

/** Hai tab Ảnh / Tệp. Mũi tên trái phải đổi tab, như mẫu tablist của WAI-ARIA. */
function FileKindTabs({
  panelId,
  value,
  onChange,
}: {
  /** id của bảng thông tin — tiền tố cho id của tab và tabpanel. */
  panelId: string;
  value: ChatSharedFileKind;
  onChange: (kind: ChatSharedFileKind) => void;
}): JSX.Element {
  const t = useT();
  const labels: Record<ChatSharedFileKind, { label: string; icon: ReactNode }> = {
    image: { label: t('Ảnh'), icon: <ImageIcon className="h-3.5 w-3.5" aria-hidden /> },
    file: { label: t('Tệp'), icon: <FileText className="h-3.5 w-3.5" aria-hidden /> },
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const index = CHAT_SHARED_FILE_KINDS.indexOf(value);
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const next =
      CHAT_SHARED_FILE_KINDS[
        (index + step + CHAT_SHARED_FILE_KINDS.length) % CHAT_SHARED_FILE_KINDS.length
      ]!;
    onChange(next);
    document.getElementById(`${panelId}-files-tab-${next}`)?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={t('Loại tệp')}
      onKeyDown={onKeyDown}
      className="grid grid-cols-2 gap-1 rounded-lg bg-sunken p-1"
    >
      {CHAT_SHARED_FILE_KINDS.map((kind) => {
        const selected = kind === value;
        return (
          <button
            key={kind}
            id={`${panelId}-files-tab-${kind}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${panelId}-files-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(kind)}
            className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition ${
              selected ? 'bg-surface font-medium text-content shadow-sm' : 'text-content-soft'
            }`}
          >
            {labels[kind].icon}
            {labels[kind].label}
          </button>
        );
      })}
    </div>
  );
}

function SectionToggle({
  icon,
  label,
  open,
  onToggle,
}: {
  icon: ReactNode;
  label: string;
  open: boolean;
  onToggle: () => void;
}): JSX.Element {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left text-sm font-medium text-content hover:bg-sunken"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sunken text-content-soft">
        {icon}
      </span>
      <span className="flex-1">{label}</span>
      <ChevronDown
        className={`h-4 w-4 text-content-muted transition-transform ${open ? 'rotate-180' : ''}`}
        aria-hidden
      />
    </button>
  );
}

function Stat({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}): JSX.Element {
  return (
    <div className="rounded-lg bg-sunken px-2.5 py-2">
      <dt className="flex items-center gap-1 text-[11px] text-content-muted">
        {icon}
        {label}
      </dt>
      <dd className="mt-0.5 text-sm font-semibold text-content">{value}</dd>
    </div>
  );
}

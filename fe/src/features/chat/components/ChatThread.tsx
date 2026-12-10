import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Ellipsis,
  Loader2,
  MessageCircle,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { AxiosError } from 'axios';
import type { ChatAttachmentInput, ChatPeer, ChatReactionKey } from '@enghabit/shared';
import { useBreadcrumbTail } from '../../../shared/components/Breadcrumb';
import { Avatar } from '../../../shared/components/Sidebar';
import { ErrorState, Skeleton } from '../../../shared/components/ui';
import { useToast } from '../../../shared/components/Toast';
import { useConfirm } from '../../../shared/components/ConfirmDialog';
import { useLocale, useT } from '../../../shared/i18n/language';
import { getErrorMessage } from '../../../shared/lib/api-client';
import { formatDateTime } from '../../../shared/lib/date-time';
import { timeAgo } from '../../notifications/components/notification-display';
import { UserProfileDialog } from '../../friends/components/UserProfileDialog';
import {
  chatKeys,
  flattenMessages,
  useChatLive,
  useChatMessages,
  useChatThread,
  useHideMessage,
  useIsOnline,
  useMarkRead,
  useReact,
  useSendMessage,
  useUnsendMessage,
} from '../chat.hooks';
import { dividerTime, layoutMessages, type MessageLayout } from '../chat.display';
import { CHAT_BACKGROUND_STYLES } from '../chat.backgrounds';
import { ChatInfoPanel } from './ChatInfoPanel';
import { ChatAttachments, PendingAttachment } from './ChatAttachments';
import { MessageActions, ReactionPill, type MessagePopover } from './MessageActions';
import { MessageComposer } from './MessageComposer';
import { PeerAvatar } from './PeerAvatar';

/** Tin mình vừa bấm gửi, máy chủ chưa xác nhận. Chỉ sống trong khung chat này. */
interface PendingMessage {
  key: string;
  body: string;
  attachments: ChatAttachmentInput[];
  failed: boolean;
}

/** Cách đáy dưới chừng này điểm ảnh thì coi như đang ở đáy — tin mới đến sẽ kéo xuống theo. */
const STICK_THRESHOLD = 96;

const INFO_PANEL_ID = 'chat-info-panel';

export function ChatThread({
  peerId,
  me,
  infoOpen,
  onToggleInfo,
}: {
  peerId: number;
  me: number;
  /** Bảng thông tin bên phải — trạng thái giữ ở ChatPage để đổi cuộc vẫn mở/đóng như cũ. */
  infoOpen: boolean;
  onToggleInfo: (open: boolean) => void;
}): JSX.Element {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const thread = useChatThread(peerId);
  const messagesQuery = useChatMessages(peerId);
  const send = useSendMessage(peerId, queryClient);
  const markRead = useMarkRead(peerId);
  const react = useReact(peerId, me, queryClient);
  const unsend = useUnsendMessage(peerId, queryClient);
  const hide = useHideMessage(peerId, queryClient);
  const confirm = useConfirm();
  const typing = useChatLive((state) => state.typing[peerId] ?? false);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);

  useBreadcrumbTail(thread.data?.peer.name ?? null);

  const messages = useMemo(() => flattenMessages(messagesQuery.data), [messagesQuery.data]);
  const rows = useMemo(() => layoutMessages(messages), [messages]);

  // --- Cuộn ---------------------------------------------------------------
  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  /** Chiều cao khung lúc bắt đầu tải tin cũ — để giữ nguyên chỗ đang đọc khi tin cũ chèn lên trên. */
  const heightBeforeOlder = useRef<number | null>(null);
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = messagesQuery;

  const scrollToBottom = useCallback(() => {
    const el = scroller.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, []);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (heightBeforeOlder.current !== null && !isFetchingNextPage) {
      el.scrollTop += el.scrollHeight - heightBeforeOlder.current;
      heightBeforeOlder.current = null;
      return;
    }
    scrollToBottom();
  }, [messages.length, pending.length, typing, isFetchingNextPage, scrollToBottom]);

  const onScroll = (): void => {
    const el = scroller.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_THRESHOLD;
    if (el.scrollTop < 120 && hasNextPage && !isFetchingNextPage) {
      heightBeforeOlder.current = el.scrollHeight;
      void fetchNextPage();
    }
  };

  // --- Đã đọc ---------------------------------------------------------------
  const lastFromPeer = useMemo(
    () => [...messages].reverse().find((m) => m.senderId === peerId),
    [messages, peerId],
  );
  const markedUpTo = useRef(0);
  const { mutate: mark } = markRead;
  useEffect(() => {
    const id = lastFromPeer?.id;
    if (!id) return;
    // Chỉ tính là đã đọc khi tab đang hiện — tin tới lúc đang ở tab khác vẫn phải còn "chưa đọc".
    const tryMark = (): void => {
      if (document.visibilityState !== 'visible' || markedUpTo.current >= id) return;
      markedUpTo.current = id;
      mark(id);
    };
    tryMark();
    document.addEventListener('visibilitychange', tryMark);
    return () => document.removeEventListener('visibilitychange', tryMark);
  }, [lastFromPeer?.id, mark]);

  // --- Gửi ------------------------------------------------------------------
  const deliver = (item: PendingMessage): void => {
    send.mutate(
      { body: item.body, attachments: item.attachments },
      {
        onSuccess: () => setPending((list) => list.filter((p) => p.key !== item.key)),
        onError: (error) => {
          setPending((list) => list.map((p) => (p.key === item.key ? { ...p, failed: true } : p)));
          toast.error(getErrorMessage(error));
          // Bị từ chối vì không còn là bạn bè: tải lại để khoá ô soạn tin.
          if (error instanceof AxiosError && error.response?.status === 403) {
            void queryClient.invalidateQueries({ queryKey: chatKeys.thread(peerId) });
          }
        },
      },
    );
  };

  const onSend = (body: string, attachments: ChatAttachmentInput[]): void => {
    const item: PendingMessage = {
      key: `${Date.now()}-${Math.random()}`,
      body,
      attachments,
      failed: false,
    };
    stickToBottom.current = true;
    setPending((list) => [...list, item]);
    deliver(item);
  };

  const retry = (item: PendingMessage): void => {
    setPending((list) => list.map((p) => (p.key === item.key ? { ...p, failed: false } : p)));
    deliver(item);
  };

  // --- Thao tác trên một tin ------------------------------------------------
  const onReact = (messageId: number, reaction: ChatReactionKey | null): void => {
    react.mutate(
      { messageId, reaction },
      { onError: (error) => toast.error(getErrorMessage(error)) },
    );
  };

  const onUnsend = async (messageId: number): Promise<void> => {
    const name = thread.data?.peer.name ?? '';
    const accepted = await confirm({
      title: t('Thu hồi tin nhắn này?'),
      message: t(
        'Tin nhắn, ảnh và tệp trong đó sẽ bị xoá với cả bạn và {name}. Khung chat chỉ còn dòng "đã thu hồi một tin nhắn".',
        { name },
      ),
      confirmLabel: t('Thu hồi'),
      tone: 'danger',
    });
    if (!accepted) return;
    unsend.mutate(messageId, { onError: (error) => toast.error(getErrorMessage(error)) });
  };

  const onHide = async (messageId: number): Promise<void> => {
    const name = thread.data?.peer.name ?? '';
    const accepted = await confirm({
      title: t('Gỡ tin nhắn ở phía bạn?'),
      message: t('Tin nhắn chỉ biến mất khỏi khung chat của bạn. {name} vẫn thấy nó như cũ.', {
        name,
      }),
      confirmLabel: t('Gỡ'),
    });
    if (!accepted) return;
    hide.mutate(messageId, { onError: (error) => toast.error(getErrorMessage(error)) });
  };

  // --- Vẽ -------------------------------------------------------------------
  if (thread.isError) {
    return (
      <div className="flex flex-1 flex-col">
        <ThreadBackBar />
        <div className="p-6">
          <ErrorState
            message={getErrorMessage(thread.error)}
            onRetry={() => void thread.refetch()}
          />
        </div>
      </div>
    );
  }

  const peer = thread.data?.peer;
  const lastOwnId = [...messages].reverse().find((m) => m.senderId === me)?.id;
  const lastMessage = messages[messages.length - 1];
  const seen = Boolean(lastOwnId && (thread.data?.peerLastReadMessageId ?? 0) >= lastOwnId);

  const background =
    CHAT_BACKGROUND_STYLES[thread.data?.background ?? 'default'] ?? CHAT_BACKGROUND_STYLES.default;

  return (
    // `relative`: dưới `xl` bảng thông tin phủ lên khung chat, neo vào khối này.
    <div className="relative flex min-h-0 flex-1">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <ThreadHeader
          peer={peer}
          typing={typing}
          onOpenProfile={() => setProfileOpen(true)}
          infoOpen={infoOpen}
          onToggleInfo={() => onToggleInfo(!infoOpen)}
        />

        <div
          ref={scroller}
          onScroll={onScroll}
          className={`flex-1 overflow-y-auto px-3 py-4 sm:px-4 ${background.className}`}
          role="log"
          aria-live="polite"
          aria-label={peer ? t('Tin nhắn với {name}', { name: peer.name }) : t('Trò chuyện')}
        >
          {messagesQuery.isLoading && <MessagesSkeleton />}
          {messagesQuery.isError && (
            <ErrorState
              message={getErrorMessage(messagesQuery.error)}
              onRetry={() => void messagesQuery.refetch()}
            />
          )}

          {isFetchingNextPage && (
            <div className="flex justify-center py-2">
              <Loader2
                className="h-4 w-4 animate-spin text-content-muted"
                aria-label={t('Đang tải tin cũ hơn')}
              />
            </div>
          )}
          {messagesQuery.isSuccess && !hasNextPage && peer && (
            <ThreadIntro peer={peer} empty={messages.length === 0} />
          )}

          <ol className="space-y-0.5">
            {rows.map((row) => (
              <MessageRow
                key={row.message.id}
                row={row}
                me={me}
                peer={peer}
                canReact={Boolean(thread.data?.canSend)}
                onMediaLoad={scrollToBottom}
                onReact={(reaction) => onReact(row.message.id, reaction)}
                onUnsend={() => void onUnsend(row.message.id)}
                onHide={() => void onHide(row.message.id)}
              />
            ))}
          </ol>

          {lastMessage && lastMessage.id === lastOwnId && pending.length === 0 && (
            <p className="mt-1 text-right">
              <span className="rounded-full bg-surface/85 px-1.5 py-0.5 text-[11px] text-content-muted">
                {seen ? t('Đã xem') : t('Đã gửi')}
              </span>
            </p>
          )}

          {pending.length > 0 && (
            <ol className="mt-0.5 space-y-0.5">
              {pending.map((item) => (
                <PendingRow
                  key={item.key}
                  item={item}
                  onRetry={() => retry(item)}
                  onDiscard={() => setPending((list) => list.filter((p) => p.key !== item.key))}
                />
              ))}
            </ol>
          )}

          {typing && peer && <TypingBubble peer={peer} />}
        </div>

        {thread.data && !thread.data.canSend && (
          <p className="border-t border-line bg-sunken px-4 py-2 text-center text-xs text-content-muted">
            {t('Hai bạn không còn là bạn bè. Kết bạn lại để tiếp tục nhắn tin.')}
          </p>
        )}
        <MessageComposer peerId={peerId} disabled={!thread.data?.canSend} onSend={onSend} />
      </div>

      {infoOpen && thread.data && (
        <ChatInfoPanel
          id={INFO_PANEL_ID}
          peerId={peerId}
          thread={thread.data}
          onClose={() => onToggleInfo(false)}
          onOpenProfile={() => setProfileOpen(true)}
        />
      )}

      {profileOpen && peer && (
        <UserProfileDialog publicId={peer.publicId} onClose={() => setProfileOpen(false)} />
      )}
    </div>
  );
}

function ThreadBackBar(): JSX.Element {
  const t = useT();
  return (
    <div className="flex items-center gap-2 border-b border-line px-2 py-2 md:hidden">
      <Link
        to="/chat"
        className="rounded-full p-2 text-content-muted hover:bg-sunken"
        aria-label={t('Quay lại danh sách trò chuyện')}
      >
        <ArrowLeft className="h-5 w-5" aria-hidden />
      </Link>
    </div>
  );
}

function ThreadHeader({
  peer,
  typing,
  onOpenProfile,
  infoOpen,
  onToggleInfo,
}: {
  peer: ChatPeer | undefined;
  typing: boolean;
  onOpenProfile: () => void;
  infoOpen: boolean;
  onToggleInfo: () => void;
}): JSX.Element {
  const t = useT();
  const locale = useLocale();
  const online = useIsOnline(peer);

  const status = typing
    ? t('Đang soạn tin…')
    : online
      ? t('Đang hoạt động')
      : peer?.lastActiveAt
        ? t('Hoạt động {ago}', { ago: timeAgo(peer.lastActiveAt, t, locale) })
        : '';

  return (
    <div className="flex items-center gap-2 border-b border-line px-2 py-2 sm:px-3">
      <Link
        to="/chat"
        className="rounded-full p-2 text-content-muted hover:bg-sunken md:hidden"
        aria-label={t('Quay lại danh sách trò chuyện')}
      >
        <ArrowLeft className="h-5 w-5" aria-hidden />
      </Link>
      {peer ? (
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex min-w-0 items-center gap-2.5 rounded-lg p-1 pr-2 text-left hover:bg-sunken"
          aria-label={t('Xem trang cá nhân của {name}', { name: peer.name })}
        >
          <PeerAvatar peer={peer} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-content">{peer.name}</span>
            {status && (
              <span
                className={`block truncate text-xs ${online || typing ? 'text-success' : 'text-content-muted'}`}
              >
                {status}
              </span>
            )}
          </span>
        </button>
      ) : (
        <div className="flex items-center gap-2.5 p-1">
          <Skeleton className="h-9 w-9 rounded-full" />
          <Skeleton className="h-4 w-32" />
        </div>
      )}
      {/* Nút "xem thêm" mở bảng thông tin bên phải, như Messenger. */}
      <button
        type="button"
        onClick={onToggleInfo}
        disabled={!peer}
        aria-expanded={infoOpen}
        aria-controls={INFO_PANEL_ID}
        aria-label={t('Thông tin cuộc trò chuyện')}
        title={t('Thông tin cuộc trò chuyện')}
        className={`ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-40 ${
          infoOpen
            ? 'bg-brand-soft text-brand-strong'
            : 'text-content-muted hover:bg-sunken hover:text-content'
        }`}
      >
        <Ellipsis className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}

function ThreadIntro({ peer, empty }: { peer: ChatPeer; empty: boolean }): JSX.Element {
  const t = useT();
  return (
    <div className="mx-auto mb-6 mt-2 flex w-fit flex-col items-center rounded-2xl bg-surface/85 px-5 py-3 text-center">
      <Avatar name={peer.name} src={peer.avatarDataUrl} frameUrl={peer.avatarFrameUrl} size="lg" />
      <p className="mt-2 font-semibold text-content">{peer.name}</p>
      <p className="mt-0.5 text-xs text-content-muted">
        {empty
          ? t('Hãy gửi lời chào đầu tiên tới {name}.', { name: peer.name })
          : t('Đây là đầu cuộc trò chuyện của hai bạn.')}
      </p>
    </div>
  );
}

function MessageRow({
  row,
  me,
  peer,
  canReact,
  onMediaLoad,
  onReact,
  onUnsend,
  onHide,
}: {
  row: MessageLayout;
  me: number;
  peer: ChatPeer | undefined;
  /** Còn là bạn bè — hết là bạn thì chỉ còn đọc lại, như ô soạn tin. */
  canReact: boolean;
  onMediaLoad: () => void;
  onReact: (reaction: ChatReactionKey | null) => void;
  onUnsend: () => void;
  onHide: () => void;
}): JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { message, divider, first, last } = row;
  const mine = message.senderId === me;
  const [popover, setPopover] = useState<MessagePopover>(null);
  const reactable = canReact && !message.unsent;
  const myReaction = message.reactions.find((item) => item.userId === me)?.reaction ?? null;

  const actions = (
    <MessageActions
      mine={mine}
      open={popover}
      onOpenChange={setPopover}
      myReaction={myReaction}
      canReact={reactable}
      canUnsend={mine && !message.unsent}
      onReact={onReact}
      onUnsend={onUnsend}
      onHide={onHide}
    />
  );

  return (
    <li>
      {divider && (
        <p className="my-3 text-center">
          {/* Viên nền thẻ: chữ nằm thẳng trên nền khung chat (có thể là màu hay hoạ tiết) vẫn đọc được. */}
          <span className="rounded-full bg-surface/85 px-2 py-0.5 text-[11px] font-medium text-content-muted">
            {dividerTime(message.createdAt, locale)}
          </span>
        </p>
      )}
      <div
        className={`group/msg flex items-end gap-2 ${first ? 'mt-2' : ''} ${
          message.reactions.length > 0 ? 'mb-1.5' : ''
        }`}
      >
        {!mine && (
          <span className="w-7 shrink-0">
            {last && peer && <Avatar name={peer.name} src={peer.avatarDataUrl} size="sm" />}
          </span>
        )}
        <div
          className={`flex min-w-0 flex-1 items-center gap-1 ${mine ? 'justify-end' : 'justify-start'}`}
        >
          {mine && actions}
          {/* tabIndex -1: chạm vào tin trên màn cảm ứng là focus nó, nhờ vậy nút thao tác hiện ra. */}
          <div
            tabIndex={-1}
            className={`flex max-w-[78%] flex-col gap-1 outline-none sm:max-w-[65%] ${mine ? 'items-end' : 'items-start'}`}
          >
            {message.unsent ? (
              <p
                title={formatDateTime(message.createdAt, locale)}
                className="rounded-2xl border border-line bg-surface/85 px-3.5 py-2 text-sm italic text-content-muted"
              >
                {mine
                  ? t('Bạn đã thu hồi một tin nhắn')
                  : t('{name} đã thu hồi một tin nhắn', { name: peer?.name ?? '' })}
              </p>
            ) : (
              <>
                <ChatAttachments
                  attachments={message.attachments}
                  mine={mine}
                  onMediaLoad={onMediaLoad}
                />
                {message.body && (
                  <Bubble
                    mine={mine}
                    first={first}
                    last={last}
                    title={formatDateTime(message.createdAt, locale)}
                  >
                    {message.body}
                  </Bubble>
                )}
              </>
            )}
            {message.reactions.length > 0 && (
              <ReactionPill
                reactions={message.reactions}
                me={me}
                peerName={peer?.name ?? ''}
                mine={mine}
                onClick={reactable ? () => setPopover('react') : undefined}
              />
            )}
          </div>
          {!mine && actions}
        </div>
      </div>
    </li>
  );
}

/**
 * Bong bóng chữ. Bo góc theo vị trí trong cụm như Messenger: góc phía người gửi nhỏ lại ở
 * chỗ hai bong bóng chạm nhau, để cả cụm đọc thành một khối.
 */
function Bubble({
  mine,
  first,
  last,
  title,
  muted = false,
  children,
}: {
  mine: boolean;
  first: boolean;
  last: boolean;
  title?: string;
  muted?: boolean;
  children: string;
}): JSX.Element {
  const corners = mine
    ? `${first ? '' : 'rounded-tr-md'} ${last ? '' : 'rounded-br-md'}`
    : `${first ? '' : 'rounded-tl-md'} ${last ? '' : 'rounded-bl-md'}`;
  const colors = mine ? 'bg-brand text-on-brand' : 'border border-line bg-sunken text-content';
  return (
    <p
      title={title}
      className={`whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${colors} ${corners} ${muted ? 'opacity-80' : ''}`}
    >
      {children}
    </p>
  );
}

function PendingRow({
  item,
  onRetry,
  onDiscard,
}: {
  item: PendingMessage;
  onRetry: () => void;
  onDiscard: () => void;
}): JSX.Element {
  const t = useT();
  /*
    Vẽ TÁCH sẵn như máy chủ sẽ tách: mỗi tệp một tin, chữ là tin cuối (chat.service.sendMessage).
    Gửi xong, các tin thật thay đúng vào chỗ này mà không nhảy bố cục. Trạng thái gửi vẫn
    chung một dòng vì cả loạt được ghi trong một transaction — đủ hoặc không tin nào.
  */
  return (
    <li className="flex flex-col items-end gap-0.5">
      {item.attachments.map((file, index) => (
        <span key={`${index}-${file.fileName}`} className="max-w-[78%] sm:max-w-[65%]">
          <PendingAttachment file={file} />
        </span>
      ))}
      {item.body && (
        <span className="max-w-[78%] sm:max-w-[65%]">
          <Bubble mine first={item.attachments.length === 0} last muted>
            {item.body}
          </Bubble>
        </span>
      )}
      {item.failed ? (
        <span className="flex items-center gap-2 text-[11px] text-danger">
          <AlertCircle className="h-3.5 w-3.5" aria-hidden />
          {t('Chưa gửi được')}
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline"
          >
            <RotateCcw className="h-3 w-3" aria-hidden />
            {t('Thử lại')}
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline"
          >
            <Trash2 className="h-3 w-3" aria-hidden />
            {t('Bỏ')}
          </button>
        </span>
      ) : (
        <span className="text-[11px] text-content-muted">{t('Đang gửi…')}</span>
      )}
    </li>
  );
}

function TypingBubble({ peer }: { peer: ChatPeer }): JSX.Element {
  const t = useT();
  return (
    <div
      className="mt-2 flex items-end gap-2"
      aria-label={t('{name} đang soạn tin', { name: peer.name })}
    >
      <Avatar name={peer.name} src={peer.avatarDataUrl} size="sm" />
      <span className="flex items-center gap-1 rounded-2xl border border-line bg-sunken px-3.5 py-3">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="h-1.5 w-1.5 rounded-full bg-content-muted motion-safe:animate-pulse"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </span>
    </div>
  );
}

function MessagesSkeleton(): JSX.Element {
  return (
    <div className="space-y-3" aria-hidden>
      <Skeleton className="h-9 w-48" />
      <Skeleton className="ml-auto h-9 w-40" />
      <Skeleton className="h-9 w-56" />
      <Skeleton className="ml-auto h-14 w-52" />
    </div>
  );
}

/** Khung bên phải khi chưa chọn cuộc nào (chỉ hiện trên màn hình rộng). */
export function NoThreadSelected(): JSX.Element {
  const t = useT();
  return (
    <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-brand-strong">
        <MessageCircle className="h-6 w-6" aria-hidden />
      </span>
      <p className="mt-3 font-semibold text-content">{t('Chọn một cuộc trò chuyện')}</p>
      <p className="mt-1 max-w-xs text-sm text-content-muted">
        {t('Hoặc chọn một người bạn ở danh sách bên trái để bắt đầu nhắn tin.')}
      </p>
    </div>
  );
}

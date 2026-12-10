import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, PanelLeftClose, PanelLeftOpen, Search, UserPlus } from 'lucide-react';
import type { ChatConversationSummary, ChatPeer, FriendUser } from '@enghabit/shared';
import { ErrorState, Skeleton } from '../../../shared/components/ui';
import { useLocale, useT, type TranslateFn } from '../../../shared/i18n/language';
import { getErrorMessage } from '../../../shared/lib/api-client';
import { useFriends } from '../../friends/friends.hooks';
import { useConversations } from '../chat.hooks';
import { shortTime } from '../chat.display';
import { PeerAvatar } from './PeerAvatar';

/**
 * Cột trái: hộp thư và bạn bè chưa từng nhắn.
 *
 * `compact`: cột thu hẹp chỉ còn avatar (tên nằm trong `title` và `aria-label`), chấm báo
 * tin chưa đọc ở góc avatar — như sidebar thu gọn của app. Ô tìm kiếm ẩn đi vì không còn
 * chỗ hiện kết quả có tên; mở rộng lại là thấy. Bạn bè lấy từ cache của trang Bạn bè
 * (`useFriends`) — không có endpoint "danh bạ" riêng cho tin nhắn.
 */
export function ConversationList({
  activePeerId,
  me,
  compact = false,
  onToggleCompact,
}: {
  activePeerId: number;
  me: number;
  compact?: boolean;
  /** Không truyền = không cho thu hẹp (màn hình một cột). */
  onToggleCompact?: () => void;
}): JSX.Element {
  const t = useT();
  const conversations = useConversations();
  const friends = useFriends();
  const [search, setSearch] = useState('');

  const needle = compact ? '' : search.trim().toLowerCase();
  const visible = useMemo(
    () =>
      (conversations.data ?? []).filter((item) => item.peer.name.toLowerCase().includes(needle)),
    [conversations.data, needle],
  );
  const newChats = useMemo(() => {
    const talked = new Set((conversations.data ?? []).map((item) => item.peer.userId));
    return (friends.data?.friends ?? [])
      .filter((friend) => !talked.has(friend.userId) && friend.name.toLowerCase().includes(needle))
      .map(friendToPeer);
  }, [conversations.data, friends.data, needle]);

  const toggle = onToggleCompact && (
    <button
      type="button"
      onClick={onToggleCompact}
      aria-expanded={!compact}
      aria-label={compact ? t('Mở rộng danh sách trò chuyện') : t('Thu hẹp danh sách trò chuyện')}
      title={compact ? t('Mở rộng danh sách trò chuyện') : t('Thu hẹp danh sách trò chuyện')}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-content-muted transition-colors hover:bg-sunken hover:text-content"
    >
      {compact ? (
        <PanelLeftOpen className="h-5 w-5" aria-hidden />
      ) : (
        <PanelLeftClose className="h-5 w-5" aria-hidden />
      )}
    </button>
  );

  if (compact) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center">
        <h1 className="sr-only">{t('Trò chuyện')}</h1>
        <div className="flex w-full justify-center border-b border-line py-3">{toggle}</div>
        <div className="w-full flex-1 overflow-y-auto py-2">
          {conversations.isLoading && <ListSkeleton compact />}
          {conversations.isError && (
            <button
              type="button"
              onClick={() => void conversations.refetch()}
              className="mx-auto block rounded-full p-2 text-danger hover:bg-danger-soft"
              aria-label={getErrorMessage(conversations.error)}
              title={getErrorMessage(conversations.error)}
            >
              <MessageCircle className="h-5 w-5" aria-hidden />
            </button>
          )}
          <ul className="flex flex-col items-center gap-1" aria-label={t('Cuộc trò chuyện')}>
            {visible.map((item) => (
              <li key={item.peer.userId}>
                <CompactLink
                  peer={item.peer}
                  active={item.peer.userId === activePeerId}
                  unread={item.unreadCount}
                />
              </li>
            ))}
          </ul>
          {newChats.length > 0 && (
            <>
              <div className="mx-auto my-2 w-8 border-t border-line" aria-hidden />
              <ul className="flex flex-col items-center gap-1" aria-label={t('Bắt đầu trò chuyện')}>
                {newChats.map((peer) => (
                  <li key={peer.userId}>
                    <CompactLink peer={peer} active={peer.userId === activePeerId} unread={0} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-line px-4 pb-3 pt-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-bold text-content">{t('Trò chuyện')}</h1>
          {toggle}
        </div>
        <div className="relative mt-3">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('Tìm bạn bè')}
            aria-label={t('Tìm bạn bè')}
            className="ui-control w-full rounded-full border border-line bg-sunken py-2 pl-9 pr-3 text-sm text-content placeholder:text-content-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {conversations.isLoading && <ListSkeleton />}
        {conversations.isError && (
          <ErrorState
            message={getErrorMessage(conversations.error)}
            onRetry={() => void conversations.refetch()}
          />
        )}

        {visible.length > 0 && (
          <ul className="space-y-0.5" aria-label={t('Cuộc trò chuyện')}>
            {visible.map((item) => (
              <li key={item.peer.userId}>
                <ConversationRow item={item} active={item.peer.userId === activePeerId} me={me} />
              </li>
            ))}
          </ul>
        )}

        {newChats.length > 0 && (
          <>
            <p className="mb-1 mt-4 px-2 text-xs font-semibold uppercase tracking-wider text-content-muted">
              {t('Bắt đầu trò chuyện')}
            </p>
            <ul className="space-y-0.5">
              {newChats.map((peer) => (
                <li key={peer.userId}>
                  <PeerLink peer={peer} active={peer.userId === activePeerId}>
                    <span className="text-xs text-content-muted">{t('Gửi tin nhắn đầu tiên')}</span>
                  </PeerLink>
                </li>
              ))}
            </ul>
          </>
        )}

        {conversations.isSuccess &&
          friends.isSuccess &&
          visible.length === 0 &&
          newChats.length === 0 && (
            <EmptyList
              searching={needle !== ''}
              hasFriends={(friends.data?.friends.length ?? 0) > 0}
            />
          )}
      </div>
    </div>
  );
}

function ConversationRow({
  item,
  active,
  me,
}: {
  item: ChatConversationSummary;
  active: boolean;
  me: number;
}): JSX.Element {
  const t = useT();
  const locale = useLocale();
  const unread = item.unreadCount > 0;
  const last = item.lastMessage;

  return (
    <PeerLink peer={item.peer} active={active} bold={unread}>
      <span className="flex items-center gap-1.5 text-xs">
        <span
          className={`min-w-0 truncate ${unread ? 'font-semibold text-content' : 'text-content-muted'}`}
        >
          {last ? previewText(last, me, t) : ''}
        </span>
        {last && (
          <span className="shrink-0 text-content-muted">· {shortTime(last.createdAt, locale)}</span>
        )}
      </span>
      {unread && (
        <span
          className="absolute right-2.5 top-1/2 min-w-5 -translate-y-1/2 rounded-full bg-brand px-1.5 py-0.5 text-center text-[10px] font-semibold leading-none text-on-brand"
          aria-label={t('{n} tin chưa đọc', { n: item.unreadCount })}
        >
          {item.unreadCount > 99 ? '99+' : item.unreadCount}
        </span>
      )}
    </PeerLink>
  );
}

function CompactLink({
  peer,
  active,
  unread,
}: {
  peer: ChatPeer;
  active: boolean;
  unread: number;
}): JSX.Element {
  const t = useT();
  const name =
    unread > 0 ? t('{name} ({n} tin chưa đọc)', { name: peer.name, n: unread }) : peer.name;
  return (
    <Link
      to={`/chat/${peer.userId}`}
      aria-current={active ? 'page' : undefined}
      aria-label={name}
      title={name}
      className={`relative flex rounded-xl p-1.5 transition-colors ${active ? 'bg-brand-soft' : 'hover:bg-sunken'}`}
    >
      <PeerAvatar peer={peer} />
      {unread > 0 && (
        <span
          className="absolute right-0.5 top-0.5 h-3 w-3 rounded-full border-2 border-surface bg-brand"
          aria-hidden
        />
      )}
    </Link>
  );
}

function PeerLink({
  peer,
  active,
  bold = false,
  children,
}: {
  peer: ChatPeer;
  active: boolean;
  bold?: boolean;
  children: React.ReactNode;
}): JSX.Element {
  return (
    <Link
      to={`/chat/${peer.userId}`}
      aria-current={active ? 'page' : undefined}
      className={`relative flex items-center gap-3 rounded-lg px-2 py-2 pr-10 transition-colors ${
        active ? 'bg-brand-soft' : 'hover:bg-sunken'
      }`}
    >
      <PeerAvatar peer={peer} />
      <span className="min-w-0 flex-1">
        <span
          className={`block truncate text-sm ${bold || active ? 'font-semibold' : 'font-medium'} ${active ? 'text-brand-strong' : 'text-content'}`}
        >
          {peer.name}
        </span>
        {children}
      </span>
    </Link>
  );
}

/** Dòng xem trước của tin cuối: tin của mình có tiền tố "Bạn:", tin chỉ có tệp thì nói là tệp gì. */
function previewText(
  message: NonNullable<ChatConversationSummary['lastMessage']>,
  me: number,
  t: TranslateFn,
): string {
  if (message.unsent) {
    return message.senderId === me ? t('Bạn đã thu hồi một tin nhắn') : t('Tin nhắn đã bị thu hồi');
  }
  let text = message.body;
  if (!text) {
    const images = message.attachments.filter((file) => file.isImage).length;
    text =
      images === message.attachments.length
        ? t('Đã gửi {n} ảnh', { n: images })
        : t('Đã gửi tệp {name}', {
            name: message.attachments.find((file) => !file.isImage)?.fileName ?? '',
          });
  }
  return message.senderId === me ? t('Bạn: {text}', { text }) : text;
}

function friendToPeer(friend: FriendUser): ChatPeer {
  return {
    userId: friend.userId,
    publicId: friend.publicId,
    name: friend.name,
    avatarDataUrl: friend.avatarDataUrl,
    avatarFrameUrl: friend.avatarFrameUrl,
    online: false,
    lastActiveAt: friend.lastActiveAt,
  };
}

function EmptyList({
  searching,
  hasFriends,
}: {
  searching: boolean;
  hasFriends: boolean;
}): JSX.Element {
  const t = useT();
  if (searching) {
    return (
      <p className="px-3 py-8 text-center text-sm text-content-muted">
        {t('Không tìm thấy bạn bè nào khớp')}
      </p>
    );
  }
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-sunken text-content-muted">
        {hasFriends ? (
          <MessageCircle className="h-5 w-5" aria-hidden />
        ) : (
          <UserPlus className="h-5 w-5" aria-hidden />
        )}
      </span>
      <p className="mt-3 text-sm font-medium text-content-soft">
        {hasFriends ? t('Chưa có cuộc trò chuyện nào') : t('Bạn chưa có bạn bè để nhắn tin')}
      </p>
      {!hasFriends && (
        <Link
          to="/friends?tab=find"
          className="mt-2 text-sm font-medium text-brand-strong hover:underline"
        >
          {t('Tìm bạn')}
        </Link>
      )}
    </div>
  );
}

function ListSkeleton({ compact = false }: { compact?: boolean }): JSX.Element {
  if (compact) {
    return (
      <div className="flex flex-col items-center gap-2 py-1" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-9 w-9 rounded-full" />
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-2 p-1" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-9 w-9 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

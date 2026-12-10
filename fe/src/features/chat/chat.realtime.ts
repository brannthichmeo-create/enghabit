import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ChatEvent,
  FeatureKey,
  type ChatBackgroundEvent,
  UserRole,
  type ChatMessageEvent,
  type ChatMessageRefEvent,
  type ChatReactionEvent,
  type ChatReadEvent,
  type ChatTypingEvent,
  type PresenceEvent,
} from '@enghabit/shared';
import { useAuthStore } from '../auth/auth.store';
import { useFeatureQueryEnabled } from '../feature-flags/feature-flag.hooks';
import { connectRealtime, currentSocket, disconnectRealtime } from '../../shared/lib/realtime';
import {
  applyBackground,
  applyCleared,
  applyHidden,
  applyIncomingMessage,
  applyReaction,
  applyRead,
  applyUnsent,
  chatKeys,
  useChatLive,
} from './chat.hooks';

/**
 * Nối socket và đổ sự kiện vào cache. Gắn MỘT lần trong `AppLayout`, không gắn trong trang
 * /chat: tin mới phải làm sáng huy hiệu sidebar cả khi người dùng đang ở trang khác.
 *
 * Chỉ người học và chỉ khi cờ CHAT chắc chắn bật — quản trị viên không có bạn bè, mở socket
 * cho họ chỉ tốn một kết nối của máy chủ.
 */
export function ChatRealtime(): null {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const signedIn = useAuthStore((state) => state.accessToken !== null);
  const chatEnabled = useFeatureQueryEnabled(FeatureKey.CHAT);
  const me = user?.id ?? 0;
  const active = signedIn && user?.role === UserRole.USER && chatEnabled && me > 0;

  useEffect(() => {
    if (!active) return;
    const socket = connectRealtime();

    const onMessage = (event: ChatMessageEvent): void =>
      applyIncomingMessage(queryClient, event.peerId, event.message);
    const onRead = (event: ChatReadEvent): void => applyRead(queryClient, me, event);
    const onTyping = (event: ChatTypingEvent): void =>
      useChatLive.getState().setTyping(event.peerId, event.typing);
    const onPresence = (event: PresenceEvent): void =>
      useChatLive.getState().setOnline(event.userId, event.online);
    const onBackground = (event: ChatBackgroundEvent): void =>
      applyBackground(queryClient, event.peerId, event.background);
    const onCleared = (event: { peerId: number }): void => applyCleared(queryClient, event.peerId);
    const onReaction = (event: ChatReactionEvent): void =>
      applyReaction(queryClient, event.peerId, event.messageId, event.reactions);
    const onUnsent = (event: ChatMessageRefEvent): void =>
      applyUnsent(queryClient, event.peerId, event.messageId);
    const onHidden = (event: ChatMessageRefEvent): void =>
      applyHidden(queryClient, event.peerId, event.messageId);
    /*
      Nối lại sau khi rớt mạng (hoặc máy chủ Render ngủ dậy): tin gửi tới trong lúc mất kết
      nối không bao giờ được đẩy lại, nên tải lại toàn bộ dữ liệu tin nhắn đang có trong cache.
    */
    const onReconnect = (): void => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.all });
    };

    socket.on(ChatEvent.MESSAGE, onMessage);
    socket.on(ChatEvent.READ, onRead);
    socket.on(ChatEvent.TYPING, onTyping);
    socket.on(ChatEvent.PRESENCE, onPresence);
    socket.on(ChatEvent.BACKGROUND, onBackground);
    socket.on(ChatEvent.CLEARED, onCleared);
    socket.on(ChatEvent.REACTION, onReaction);
    socket.on(ChatEvent.UNSENT, onUnsent);
    socket.on(ChatEvent.HIDDEN, onHidden);
    socket.io.on('reconnect', onReconnect);

    return () => {
      socket.off(ChatEvent.MESSAGE, onMessage);
      socket.off(ChatEvent.READ, onRead);
      socket.off(ChatEvent.TYPING, onTyping);
      socket.off(ChatEvent.PRESENCE, onPresence);
      socket.off(ChatEvent.BACKGROUND, onBackground);
      socket.off(ChatEvent.CLEARED, onCleared);
      socket.off(ChatEvent.REACTION, onReaction);
      socket.off(ChatEvent.UNSENT, onUnsent);
      socket.off(ChatEvent.HIDDEN, onHidden);
      socket.io.off('reconnect', onReconnect);
      disconnectRealtime();
      useChatLive.getState().reset();
    };
  }, [active, me, queryClient]);

  return null;
}

/**
 * Báo "đang soạn tin" cho người kia. Socket chưa nối thì bỏ qua — chỉ báo, mất cũng không
 * sao. Không tự mở kết nối ở đây: `ChatRealtime` là chỗ duy nhất quyết định mở hay không.
 */
export function emitTyping(toUserId: number, typing: boolean): void {
  const socket = currentSocket();
  if (socket?.connected) socket.emit(ChatEvent.TYPING, { toUserId, typing });
}

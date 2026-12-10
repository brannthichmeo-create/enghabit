import { ChatEvent, FeatureKey, UserRole, chatTypingSchema, type ChatTypingEvent, type PresenceEvent } from '@enghabit/shared';
import { logger } from '../../lib/logger.js';
import { emitToUser, onPresenceChange, onSocketConnected } from '../../lib/realtime.js';
import { isEnabled } from '../feature-flags/feature.service.js';
import { areFriends, friendIdsOf } from './chat.service.js';

/**
 * Phần socket của tin nhắn: "đang soạn tin" và trạng thái trực tuyến.
 *
 * Tin nhắn KHÔNG gửi qua đây — đi qua REST để có đủ lớp kiểm tra (xem lib/realtime.ts).
 * "Đang soạn tin" không ghi gì nên đi thẳng, nhưng vẫn kiểm như mọi đầu vào: đúng dạng,
 * người học, tính năng đang bật, và hai người còn là bạn — không thì gửi được chỉ báo
 * "đang soạn" tới bất kỳ ai chỉ cần biết id.
 */
export function registerChatSocket(): void {
  onSocketConnected((socket, user) => {
    socket.on(ChatEvent.TYPING, (raw: unknown) => {
      void (async () => {
        const parsed = chatTypingSchema.safeParse(raw);
        if (!parsed.success || user.role !== UserRole.USER) return;
        const { toUserId, typing } = parsed.data;
        if (!(await isEnabled(FeatureKey.CHAT)) || !(await areFriends(user.sub, toUserId))) return;
        emitToUser(toUserId, ChatEvent.TYPING, { peerId: user.sub, typing } satisfies ChatTypingEvent);
      })().catch((error: unknown) => {
        logger.warn({ err: (error as Error).message }, '[chat] Lỗi khi chuyển sự kiện đang soạn tin');
      });
    });
  });

  // Chỉ bạn bè mới biết mình đang trực tuyến — người lạ không có lý do để biết.
  onPresenceChange((userId, online) => {
    void friendIdsOf(userId)
      .then((ids) => {
        for (const id of ids) emitToUser(id, ChatEvent.PRESENCE, { userId, online } satisfies PresenceEvent);
      })
      .catch((error: unknown) => {
        logger.warn({ err: (error as Error).message }, '[chat] Lỗi khi báo trạng thái trực tuyến');
      });
  });
}

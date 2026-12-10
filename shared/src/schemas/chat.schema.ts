import { z } from 'zod';
import {
  CHAT_BACKGROUNDS,
  CHAT_REACTIONS,
  MAX_ATTACHMENTS_PER_MESSAGE,
  MAX_CHAT_MESSAGE_LENGTH,
  type ChatBackground,
  type ChatReactionKey,
} from '../chat/chat.js';

/**
 * Tin nhắn giữa bạn bè. Nội dung là VĂN BẢN THUẦN, như bài đăng Cộng đồng: hiển thị như
 * chuỗi thường, không bao giờ diễn giải HTML hay Markdown.
 */

export const chatAttachmentInputSchema = z.object({
  fileName: z.string().trim().min(1, 'Tệp phải có tên').max(255),
  /** Data URL base64. Luật định dạng và dung lượng ở `parseAttachmentDataUrl` + `CHAT_ATTACHMENT_RULE`. */
  dataUrl: z.string().min(1, 'Tệp rỗng'),
});
export type ChatAttachmentInput = z.infer<typeof chatAttachmentInputSchema>;

export const sendChatMessageSchema = z
  .object({
    body: z
      .string()
      .trim()
      .max(MAX_CHAT_MESSAGE_LENGTH, `Tin nhắn tối đa ${MAX_CHAT_MESSAGE_LENGTH} ký tự`)
      .default(''),
    attachments: z
      .array(chatAttachmentInputSchema)
      .max(MAX_ATTACHMENTS_PER_MESSAGE, `Mỗi lần chỉ gửi tối đa ${MAX_ATTACHMENTS_PER_MESSAGE} tệp`)
      .default([]),
  })
  .refine((value) => value.body.length > 0 || value.attachments.length > 0, {
    message: 'Tin nhắn trống',
    path: ['body'],
  });
export type SendChatMessageInput = z.infer<typeof sendChatMessageSchema>;

/** Tải tin cũ hơn tin `before`. Bỏ trống là tải trang mới nhất. */
export const chatMessagesQuerySchema = z.object({
  before: z.coerce.number().int().positive().optional(),
});
export type ChatMessagesQuery = z.infer<typeof chatMessagesQuerySchema>;

/** Hai tab của mục "Ảnh và tệp": mỗi tab tải riêng, để tab này không chiếm hết suất của tab kia. */
export const CHAT_SHARED_FILE_KINDS = ['image', 'file'] as const;
export type ChatSharedFileKind = (typeof CHAT_SHARED_FILE_KINDS)[number];

export const chatSharedFilesQuerySchema = z.object({
  kind: z.enum(CHAT_SHARED_FILE_KINDS),
});
export type ChatSharedFilesQuery = z.infer<typeof chatSharedFilesQuerySchema>;

export const markChatReadSchema = z.object({
  messageId: z.number().int().positive(),
});
export type MarkChatReadInput = z.infer<typeof markChatReadSchema>;

export const setChatBackgroundSchema = z.object({
  background: z.enum(CHAT_BACKGROUNDS),
});
export type SetChatBackgroundInput = z.infer<typeof setChatBackgroundSchema>;

export const setChatReactionSchema = z.object({
  reaction: z.enum(CHAT_REACTIONS),
});
export type SetChatReactionInput = z.infer<typeof setChatReactionSchema>;

/** Sự kiện "đang soạn tin" client gửi lên qua socket — kiểm như mọi đầu vào khác. */
export const chatTypingSchema = z.object({
  toUserId: z.number().int().positive(),
  typing: z.boolean(),
});

export interface ChatAttachmentInfo {
  id: number;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  isImage: boolean;
}

export interface ChatReaction {
  userId: number;
  reaction: ChatReactionKey;
}

export interface ChatMessage {
  id: number;
  senderId: number;
  /** Rỗng khi tin chỉ có tệp, hoặc khi đã thu hồi. */
  body: string;
  createdAt: string;
  attachments: ChatAttachmentInfo[];
  /**
   * Người gửi đã thu hồi tin: nội dung, tệp và cảm xúc đã bị xoá khỏi DB, chỉ còn chỗ
   * trống để vẽ "… đã thu hồi một tin nhắn" như Messenger.
   */
  unsent: boolean;
  /** Mỗi người tối đa một cảm xúc — cuộc 1-1 thì tối đa hai dòng. */
  reactions: ChatReaction[];
}

/** Người ở đầu bên kia cuộc trò chuyện. */
export interface ChatPeer {
  userId: number;
  publicId: string;
  name: string;
  avatarDataUrl: string | null;
  avatarFrameUrl: string | null;
  /** Đang có kết nối socket. Chỉ là ảnh chụp lúc tải — cập nhật tiếp qua sự kiện `presence`. */
  online: boolean;
  lastActiveAt: string | null;
}

export interface ChatConversationSummary {
  peer: ChatPeer;
  lastMessage: ChatMessage | null;
  /** Số tin của người kia mà mình chưa đọc. */
  unreadCount: number;
  /** Người kia đã đọc tới tin nào của cuộc này — để vẽ "Đã xem". */
  peerLastReadMessageId: number | null;
}

export interface ChatThreadInfo {
  peer: ChatPeer;
  /** Còn là bạn bè thì mới gửi được. Huỷ kết bạn rồi vẫn đọc được lịch sử, như Messenger. */
  canSend: boolean;
  peerLastReadMessageId: number | null;
  /** Nền khung chat, chung cho hai người. */
  background: ChatBackground;
}

/** Một tệp trong mục "Ảnh và tệp" của bảng thông tin — kèm tin chứa nó. */
export interface ChatSharedFile extends ChatAttachmentInfo {
  messageId: number;
  senderId: number;
  createdAt: string;
}

export interface ChatMessagePage {
  /** Xếp CŨ → MỚI, đúng thứ tự vẽ trên màn hình. */
  messages: ChatMessage[];
  hasMore: boolean;
}

/** Payload sự kiện `chat:message`. `peerId` tính theo góc nhìn NGƯỜI NHẬN sự kiện. */
export interface ChatMessageEvent {
  peerId: number;
  message: ChatMessage;
}

/** Payload sự kiện `chat:read`. `readerId` đã đọc tới `messageId` trong cuộc với `peerId`. */
export interface ChatReadEvent {
  peerId: number;
  readerId: number;
  messageId: number;
}

export interface ChatBackgroundEvent {
  peerId: number;
  background: ChatBackground;
}

/** Payload `chat:reaction`: danh sách cảm xúc MỚI của cả tin, không phải phần chênh. */
export interface ChatReactionEvent {
  peerId: number;
  messageId: number;
  reactions: ChatReaction[];
}

/** Payload `chat:unsent` và `chat:hidden`. */
export interface ChatMessageRefEvent {
  peerId: number;
  messageId: number;
}

export interface ChatTypingEvent {
  peerId: number;
  typing: boolean;
}

export interface PresenceEvent {
  userId: number;
  online: boolean;
}

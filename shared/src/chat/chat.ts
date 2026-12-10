/**
 * Tin nhắn giữa bạn bè — luật dùng chung cho BE và FE.
 *
 * Đặc tả và các quyết định đã chốt: docs/ke-hoach-tin-nhan.md.
 */

import { ALLOWED_ATTACHMENT_MIME, isImageMime } from '../attachment/attachment.js';

/** Độ dài tối đa một tin nhắn (ký tự, sau khi cắt khoảng trắng hai đầu). */
export const MAX_CHAT_MESSAGE_LENGTH = 2000;

/**
 * Số tệp tối đa trong MỘT LẦN BẤM GỬI. Máy chủ tách mỗi tệp thành một tin riêng
 * (chat.service.sendMessage), nên tin mới luôn có tối đa một tệp — để thả cảm xúc, thu
 * hồi, gỡ được từng ảnh. Tin cũ gửi trước khi tách vẫn có thể mang nhiều tệp.
 *
 * Bị chặn bởi trần JSON 5MB của nhánh /chat trong `app.ts`: 3 × 900KB × 1,34 (base64)
 * ≈ 3,6MB. Nâng con số này thì phải nâng trần đó trước.
 */
export const MAX_ATTACHMENTS_PER_MESSAGE = 3;

/** Số tin mỗi lần tải — cuộn lên đầu khung chat thì tải thêm từng chừng này tin cũ hơn. */
export const CHAT_PAGE_SIZE = 30;

/**
 * Báo "đang soạn tin" lại sau mỗi chừng này mili giây khi người dùng còn gõ, và bên nhận
 * tự tắt chỉ báo nếu quá `CHAT_TYPING_TIMEOUT_MS` không nghe thêm gì. Bên nhận phải tự
 * tắt: tab bên gửi bị đóng ngang thì sự kiện "đã ngừng gõ" không bao giờ tới.
 */
export const CHAT_TYPING_THROTTLE_MS = 2500;
export const CHAT_TYPING_TIMEOUT_MS = 6000;

/** Tệp Office — chỉ tải về, không bao giờ mở trong trang. */
const OFFICE_MIME = [
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
] as const;

/**
 * Danh sách trắng của tin nhắn: như bài đăng (ảnh, PDF, TXT) thêm Word, Excel, PowerPoint.
 *
 * Nới hơn bài đăng vì tệp chỉ tới đúng MỘT người bạn đã kết bạn, và học tiếng Anh thì tài
 * liệu Word là chuyện thường. Vẫn KHÔNG có SVG, HTML hay tệp nén — lý do ở shared/attachment.
 * Bản có macro (.docm, .xlsm) cố ý không nhận.
 */
export const CHAT_ATTACHMENT_MIME = [...ALLOWED_ATTACHMENT_MIME, ...OFFICE_MIME] as const;

export const CHAT_ATTACHMENT_RULE = {
  allowed: CHAT_ATTACHMENT_MIME,
  typeError: 'Chỉ nhận ảnh JPG, PNG, WebP, GIF hoặc tệp PDF, TXT, Word, Excel, PowerPoint',
} as const;

const MIME_BY_EXTENSION: Record<string, (typeof CHAT_ATTACHMENT_MIME)[number]> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
  txt: 'text/plain',
  docx: OFFICE_MIME[0],
  xlsx: OFFICE_MIME[1],
  pptx: OFFICE_MIME[2],
};

/**
 * Đoán định dạng từ đuôi tệp, dùng khi trình duyệt không biết (`File.type` rỗng).
 *
 * Windows không cài Office thì `.docx` thường ra `type` rỗng, và data URL thành
 * `data:application/octet-stream` — bị từ chối dù tệp hoàn toàn hợp lệ. Chỉ FE dùng hàm
 * này; BE vẫn kiểm định dạng bằng danh sách trắng như mọi tệp khác.
 */
export function guessChatMimeType(fileName: string): string | null {
  const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXTENSION[extension] ?? null;
}

/** Tin này có phải ảnh không — dùng lại luật của shared/attachment. */
export const isChatImageMime = isImageMime;

/**
 * Nền khung chat, CHUNG cho cả hai người như "chủ đề" của Messenger: một người đổi là
 * người kia thấy ngay. Chỉ là khoá — FE quyết định vẽ thế nào (bằng token màu, nên tự
 * đổi theo theme và chế độ tối). Thêm nền mới: thêm khoá ở đây và một dòng ở FE.
 */
export const CHAT_BACKGROUNDS = ['default', 'brand', 'sky', 'blush', 'mint', 'sunny', 'dots', 'grid'] as const;
export type ChatBackground = (typeof CHAT_BACKGROUNDS)[number];
export const DEFAULT_CHAT_BACKGROUND: ChatBackground = 'default';

export function isChatBackground(value: string): value is ChatBackground {
  return (CHAT_BACKGROUNDS as readonly string[]).includes(value);
}

/**
 * Cảm xúc thả vào tin, đúng bộ sáu mặc định của Messenger. Mỗi người MỘT cảm xúc mỗi tin:
 * thả cái khác là thay, thả lại đúng cái đang có là gỡ.
 *
 * DB lưu KHOÁ, không lưu emoji: collation `utf8mb4_unicode_ci` coi nhiều emoji khác nhau là
 * bằng nhau khi so sánh, và một emoji có thể là nhiều điểm mã (❤️ = U+2764 U+FE0F).
 */
export const CHAT_REACTIONS = ['love', 'haha', 'wow', 'sad', 'angry', 'like'] as const;
export type ChatReactionKey = (typeof CHAT_REACTIONS)[number];

export const CHAT_REACTION_EMOJI: Record<ChatReactionKey, string> = {
  love: '❤️',
  haha: '😆',
  wow: '😮',
  sad: '😢',
  angry: '😠',
  like: '👍',
};

export function isChatReaction(value: string): value is ChatReactionKey {
  return (CHAT_REACTIONS as readonly string[]).includes(value);
}

/** Tên sự kiện Socket.IO. Một chỗ khai báo để hai phía không gõ lệch chuỗi. */
export const ChatEvent = {
  /** Máy chủ → client: có tin mới trong một cuộc trò chuyện. */
  MESSAGE: 'chat:message',
  /** Máy chủ → client: một bên đã đọc tới tin nào. */
  READ: 'chat:read',
  /** Hai chiều: đang soạn tin / đã ngừng. */
  TYPING: 'chat:typing',
  /** Máy chủ → các tab của CHÍNH người xoá: cuộc vừa bị xoá phía mình. */
  CLEARED: 'chat:cleared',
  /** Máy chủ → cả hai người: nền cuộc trò chuyện vừa đổi. */
  BACKGROUND: 'chat:background',
  /** Máy chủ → cả hai người: cảm xúc của một tin vừa đổi. Payload mang ĐỦ danh sách mới. */
  REACTION: 'chat:reaction',
  /** Máy chủ → cả hai người: một tin vừa bị người gửi thu hồi. */
  UNSENT: 'chat:unsent',
  /** Máy chủ → các tab của CHÍNH người gỡ: một tin vừa bị gỡ ở phía mình. */
  HIDDEN: 'chat:hidden',
  /** Máy chủ → client: một người bạn vừa trực tuyến hoặc rời mạng. */
  PRESENCE: 'presence',
} as const;

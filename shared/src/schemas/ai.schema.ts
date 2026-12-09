import { z } from 'zod';

/**
 * Trợ lý AI (module `ai`).
 *
 * Schema dùng chung FE/BE cho yêu cầu chat và các DTO trả về. Danh tính người hỏi KHÔNG
 * nằm trong bất kỳ schema nào ở đây: backend lấy từ access token, không bao giờ từ body —
 * nhận `userId` từ client là cho phép đọc tiến độ học của người khác.
 */

/** Nhóm ý định của một câu hỏi. Một câu có thể mang nhiều ý định cùng lúc. */
export const AiIntent = {
  GENERAL_QUESTION: 'GENERAL_QUESTION',
  SYSTEM_GUIDE: 'SYSTEM_GUIDE',
  VOCABULARY_HELP: 'VOCABULARY_HELP',
  GRAMMAR_HELP: 'GRAMMAR_HELP',
  READING_HELP: 'READING_HELP',
  WRITING_HELP: 'WRITING_HELP',
  LISTENING_HELP: 'LISTENING_HELP',
  SPEAKING_HELP: 'SPEAKING_HELP',
  LEARNING_ADVICE: 'LEARNING_ADVICE',
  PROGRESS_ANALYSIS: 'PROGRESS_ANALYSIS',
  STUDY_PLAN: 'STUDY_PLAN',
  NAVIGATION_HELP: 'NAVIGATION_HELP',
  OUT_OF_SCOPE: 'OUT_OF_SCOPE',
} as const;
export type AiIntent = (typeof AiIntent)[keyof typeof AiIntent];

/** Giới hạn độ dài một tin nhắn — vừa đủ cho một đoạn văn cần sửa, không đủ để nhồi cả cuốn sách. */
export const AI_MESSAGE_MAX_LENGTH = 4000;

/**
 * Ngữ cảnh màn hình người học đang đứng. Chỉ là GỢI Ý để trợ lý ưu tiên chủ đề: backend
 * vẫn kiểm quyền đọc bộ thẻ/thẻ như mọi API khác, nên gửi id của bộ người khác cũng
 * không đọc được gì.
 */
export const aiChatContextSchema = z
  .object({
    /** Đường dẫn hiện tại, vd `/library/12`. */
    page: z.string().trim().max(200).optional(),
    setId: z.number().int().positive().optional(),
  })
  .strict();
export type AiChatContext = z.infer<typeof aiChatContextSchema>;

export const aiChatRequestSchema = z
  .object({
    message: z.string().trim().min(1, 'Hãy nhập câu hỏi').max(AI_MESSAGE_MAX_LENGTH, 'Câu hỏi quá dài'),
    /** Bỏ trống để mở hội thoại mới. */
    conversationId: z.number().int().positive().optional(),
    context: aiChatContextSchema.optional(),
    /**
     * Tạo lại câu trả lời cuối: bỏ câu trả lời cũ của tin nhắn cuối cùng và trả lời lại.
     * `message` khi đó phải trùng câu hỏi cuối — backend kiểm tra.
     */
    regenerate: z.boolean().optional(),
  })
  .strict();
export type AiChatRequest = z.infer<typeof aiChatRequestSchema>;

export const aiConversationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type AiConversationQuery = z.infer<typeof aiConversationQuerySchema>;

/** Nguồn tham khảo đính kèm câu trả lời (tài liệu hướng dẫn hoặc dữ liệu hệ thống). */
export interface AiSource {
  /** `KNOWLEDGE` = tài liệu hướng dẫn đã duyệt; `DATA` = dữ liệu đọc qua công cụ. */
  kind: 'KNOWLEDGE' | 'DATA';
  title: string;
  /** Màn hình liên quan trong ứng dụng, nếu có. */
  route?: string;
}

export interface AiToolUsage {
  name: string;
  /** Nhãn tiếng Việt để hiện cho người dùng, vd "Đọc thống kê học tập". */
  label: string;
  ok: boolean;
}

export type AiMessageRole = 'USER' | 'ASSISTANT';

export interface AiMessageDto {
  id: number;
  role: AiMessageRole;
  content: string;
  intents: AiIntent[];
  sources: AiSource[];
  toolUsage: AiToolUsage[];
  suggestions: string[];
  /** Câu trả lời bị dừng giữa chừng (người dùng huỷ hoặc nhà cung cấp lỗi). */
  isPartial: boolean;
  createdAt: string;
}

export interface AiConversationSummary {
  id: number;
  title: string;
  updatedAt: string;
}

export interface AiConversationDetail extends AiConversationSummary {
  messages: AiMessageDto[];
}

/** Ghi nhớ dài hạn về người học — chỉ có khi người học tự yêu cầu trợ lý ghi nhớ. */
export const AiMemoryKind = {
  LEVEL: 'LEVEL',
  GOAL: 'GOAL',
  INTEREST: 'INTEREST',
  PREFERENCE: 'PREFERENCE',
} as const;
export type AiMemoryKind = (typeof AiMemoryKind)[keyof typeof AiMemoryKind];

export interface AiMemoryDto {
  id: number;
  kind: AiMemoryKind;
  content: string;
  createdAt: string;
}

export interface AiHealth {
  /** Quản trị máy chủ đã cấu hình nhà cung cấp mô hình chưa. */
  configured: boolean;
  provider: string | null;
  model: string | null;
  /** Gọi thử được nhà cung cấp không (chỉ kiểm khi đã cấu hình). */
  reachable: boolean;
}

/**
 * Sự kiện của luồng SSE `POST /ai/chat/stream`. Mỗi sự kiện là một dòng `data:` JSON.
 *
 * Thứ tự: `start` → (`status` | `delta`)* → `done` | `error`.
 */
export type AiStreamEvent =
  | { type: 'start'; conversationId: number; userMessageId: number; intents: AiIntent[] }
  | { type: 'status'; phase: 'thinking' | 'tool' | 'answering'; tool?: string; label?: string }
  | { type: 'delta'; text: string }
  | { type: 'done'; message: AiMessageDto; conversationId: number; title: string }
  | { type: 'error'; code: string; message: string };

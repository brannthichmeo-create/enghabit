/**
 * Lớp trừu tượng nhà cung cấp mô hình ngôn ngữ.
 *
 * Agent chỉ biết `LlmProvider`, không biết Ollama hay OpenAI — đổi mô hình là đổi biến
 * môi trường, không sửa Agent. Định dạng tin nhắn ở đây là định dạng CỦA DỰ ÁN; mỗi
 * provider tự dịch sang định dạng của API nó gọi.
 */

export interface LlmToolCall {
  id: string;
  name: string;
  /** Đối số đã parse. Provider nhận chuỗi JSON hỏng thì để `{}` và đặt `rawArguments`. */
  arguments: Record<string, unknown>;
  rawArguments?: string;
}

export type LlmMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string; toolCalls?: LlmToolCall[] }
  | { role: 'tool'; content: string; toolCallId: string; name: string };

/** Mô tả công cụ theo JSON Schema — chuẩn chung của mọi API hỗ trợ tool calling. */
export interface LlmToolSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface LlmChatRequest {
  messages: LlmMessage[];
  tools?: LlmToolSpec[];
  maxTokens?: number;
  temperature?: number;
  signal: AbortSignal;
}

export type LlmStreamChunk =
  | { type: 'text'; text: string }
  | { type: 'tool_call'; call: LlmToolCall }
  | { type: 'end'; finishReason: string | null };

export interface LlmProvider {
  readonly name: string;
  readonly model: string;
  /** Có mô hình embedding để tìm tài liệu theo nghĩa không. */
  readonly embeddingModel: string | null;
  chatStream(request: LlmChatRequest): AsyncIterable<LlmStreamChunk>;
  embed(texts: string[], signal: AbortSignal): Promise<number[][]>;
  ping(signal: AbortSignal): Promise<boolean>;
}

export type LlmErrorCode = 'TIMEOUT' | 'ABORTED' | 'UNAVAILABLE' | 'RATE_LIMITED' | 'BAD_RESPONSE' | 'AUTH';

/** Lỗi của nhà cung cấp. Thông điệp KHÔNG chứa API key hay URL kèm khoá. */
export class LlmError extends Error {
  constructor(
    readonly code: LlmErrorCode,
    message: string,
    /** Gọi lại có thể thành công (mạng chập chờn, 5xx, 429). */
    readonly retryable = false,
  ) {
    super(message);
    this.name = 'LlmError';
  }
}

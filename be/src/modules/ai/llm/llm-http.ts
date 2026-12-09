import { LlmError } from './llm.types.js';

/**
 * Phần HTTP dùng chung của các provider: hẹn giờ, thử lại, đọc luồng theo dòng.
 */

/** Gộp tín hiệu huỷ của người dùng với hẹn giờ của server. */
export function withTimeout(signal: AbortSignal, timeoutMs: number): AbortSignal {
  return AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
}

/** Phân biệt "người dùng bấm dừng" với "quá thời gian" — hai lỗi báo cho người dùng khác nhau. */
export function abortError(userSignal: AbortSignal): LlmError {
  return userSignal.aborted
    ? new LlmError('ABORTED', 'Yêu cầu đã bị huỷ')
    : new LlmError('TIMEOUT', 'Mô hình phản hồi quá lâu', true);
}

const RETRY_DELAY_MS = 800;

/**
 * POST JSON, thử lại MỘT lần khi lỗi mạng / 5xx / 429. Chỉ thử lại trước khi nhận được
 * dữ liệu: đã stream được nửa câu trả lời mà gọi lại là người dùng thấy câu bị lặp.
 */
export async function postJson(
  url: string,
  body: unknown,
  headers: Record<string, string>,
  userSignal: AbortSignal,
  timeoutMs: number,
): Promise<Response> {
  const signal = withTimeout(userSignal, timeoutMs);
  let lastError: LlmError | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await sleep(RETRY_DELAY_MS, signal);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
        signal,
      });
      if (response.ok) return response;

      const detail = await safeText(response);
      lastError = httpError(response.status, detail);
      if (!lastError.retryable) throw lastError;
    } catch (error) {
      if (error instanceof LlmError) {
        if (!error.retryable) throw error;
        lastError = error;
      } else if (signal.aborted) {
        throw abortError(userSignal);
      } else {
        lastError = new LlmError('UNAVAILABLE', 'Không kết nối được nhà cung cấp mô hình', true);
      }
    }
  }
  throw lastError ?? new LlmError('UNAVAILABLE', 'Không kết nối được nhà cung cấp mô hình', true);
}

function httpError(status: number, detail: string): LlmError {
  // Chỉ giữ một mẩu ngắn của lỗi phía nhà cung cấp — đủ để chẩn đoán, không đổ cả body vào log.
  const hint = detail.slice(0, 200);
  if (status === 401 || status === 403) return new LlmError('AUTH', `Nhà cung cấp từ chối khoá truy cập (${status})`);
  if (status === 429) return new LlmError('RATE_LIMITED', 'Nhà cung cấp đang giới hạn tần suất gọi', true);
  if (status >= 500) return new LlmError('UNAVAILABLE', `Nhà cung cấp lỗi ${status}: ${hint}`, true);
  return new LlmError('BAD_RESPONSE', `Nhà cung cấp trả lỗi ${status}: ${hint}`);
}

async function safeText(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return '';
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new LlmError('ABORTED', 'Yêu cầu đã bị huỷ'));
      },
      { once: true },
    );
  });
}

/** Đọc thân response theo từng dòng (NDJSON của Ollama, SSE của OpenAI). */
export async function* readLines(body: ReadableStream<Uint8Array> | null): AsyncGenerator<string> {
  if (!body) return;
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true });
    let newline = buffer.indexOf('\n');
    while (newline !== -1) {
      const line = buffer.slice(0, newline).replace(/\r$/, '');
      buffer = buffer.slice(newline + 1);
      if (line.trim()) yield line;
      newline = buffer.indexOf('\n');
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) yield buffer.trim();
}

/** Parse đối số công cụ — mô hình nhỏ đôi khi trả chuỗi JSON hỏng. */
export function parseArguments(raw: unknown): { args: Record<string, unknown>; raw?: string } {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return { args: raw as Record<string, unknown> };
  if (typeof raw === 'string') {
    if (!raw.trim()) return { args: {} };
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { args: parsed as Record<string, unknown> };
      }
    } catch {
      /* rơi xuống nhánh dưới */
    }
    return { args: {}, raw };
  }
  return { args: {} };
}

import type {
  AiChatRequest,
  AiConversationDetail,
  AiConversationSummary,
  AiHealth,
  AiMemoryDto,
  AiStreamEvent,
  Paginated,
} from '@enghabit/shared';
import { apiClient } from '../../shared/lib/api-client';
import { API_BASE_URL } from '../../shared/lib/config';
import { useAuthStore } from '../auth/auth.store';

export async function getHealth(): Promise<AiHealth> {
  const { data } = await apiClient.get<AiHealth>('/ai/health');
  return data;
}

export async function listConversations(): Promise<Paginated<AiConversationSummary>> {
  const { data } = await apiClient.get<Paginated<AiConversationSummary>>('/ai/conversations', {
    params: { pageSize: 50 },
  });
  return data;
}

export async function getConversation(id: number): Promise<AiConversationDetail> {
  const { data } = await apiClient.get<AiConversationDetail>(`/ai/conversations/${id}`);
  return data;
}

export async function deleteConversation(id: number): Promise<void> {
  await apiClient.delete(`/ai/conversations/${id}`);
}

export async function clearConversations(): Promise<void> {
  await apiClient.delete('/ai/conversations');
}

export async function listMemories(): Promise<AiMemoryDto[]> {
  const { data } = await apiClient.get<AiMemoryDto[]>('/ai/memories');
  return data;
}

export async function deleteMemory(id: number): Promise<void> {
  await apiClient.delete(`/ai/memories/${id}`);
}

export async function clearMemories(): Promise<void> {
  await apiClient.delete('/ai/memories');
}

/** Lỗi HTTP trước khi luồng mở (429, 503, 404…) — mang thông điệp tiếng Việt của backend. */
export class AiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AiRequestError';
  }
}

/**
 * Hỏi trợ lý qua luồng SSE.
 *
 * Dùng `fetch` chứ không dùng `apiClient`: axios trên trình duyệt không đọc được thân
 * response theo từng mẩu, nên chữ chỉ hiện khi câu trả lời đã xong hết. Vì không qua
 * interceptor của axios, hàm này tự gắn token và tự làm mới token MỘT lần khi gặp 401 —
 * cùng cách `apiClient` làm.
 */
export async function streamChat(
  body: AiChatRequest,
  onEvent: (event: AiStreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const send = (token: string | null): Promise<Response> =>
    fetch(`${API_BASE_URL}/ai/chat/stream`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal,
    });

  let response = await send(useAuthStore.getState().accessToken);
  if (response.status === 401) {
    const fresh = await useAuthStore.getState().refresh();
    if (fresh) response = await send(fresh);
  }

  if (!response.ok) {
    let code = 'HTTP_ERROR';
    let message = 'Không kết nối được trợ lý';
    try {
      const data = (await response.json()) as { error?: { code?: string; message?: string } };
      code = data.error?.code ?? code;
      message = data.error?.message ?? message;
    } catch {
      /* thân không phải JSON — giữ thông điệp mặc định */
    }
    throw new AiRequestError(response.status, code, message);
  }
  if (!response.body) throw new AiRequestError(0, 'NO_BODY', 'Trình duyệt không đọc được luồng trả lời');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    // Mỗi sự kiện SSE kết thúc bằng một dòng trống. Dòng bắt đầu bằng ":" là nhịp giữ kết nối.
    let boundary = buffer.indexOf('\n\n');
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data = block
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n');
      if (data) {
        try {
          onEvent(JSON.parse(data) as AiStreamEvent);
        } catch {
          /* sự kiện hỏng — bỏ qua, không làm đứt cả câu trả lời */
        }
      }
      boundary = buffer.indexOf('\n\n');
    }
  }
}

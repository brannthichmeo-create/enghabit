import { afterEach, describe, expect, it, vi } from 'vitest';
import { OllamaProvider } from './ollama.provider.js';
import { OpenAiCompatibleProvider } from './openai.provider.js';
import { LlmError, type LlmStreamChunk } from './llm.types.js';

function streamResponse(lines: string[], status = 200): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      // Cắt giữa dòng để chắc bộ đọc ghép đúng các mẩu.
      const joined = lines.join('\n') + '\n';
      const mid = Math.floor(joined.length / 2);
      controller.enqueue(encoder.encode(joined.slice(0, mid)));
      controller.enqueue(encoder.encode(joined.slice(mid)));
      controller.close();
    },
  });
  return new Response(body, { status });
}

async function collect(stream: AsyncIterable<LlmStreamChunk>): Promise<LlmStreamChunk[]> {
  const out: LlmStreamChunk[] = [];
  for await (const chunk of stream) out.push(chunk);
  return out;
}

const signal = () => new AbortController().signal;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Ollama', () => {
  const provider = new OllamaProvider({
    baseUrl: 'http://ollama.test',
    model: 'qwen2.5:3b',
    embeddingModel: null,
    timeoutMs: 5_000,
    contextTokens: 4_096,
    numGpu: 0,
  });

  it('gửi think:false, num_ctx, num_gpu và đọc chữ + lời gọi công cụ', async () => {
    const fetchMock = vi.fn(async () =>
      streamResponse([
        JSON.stringify({ message: { content: 'Xin ' } }),
        JSON.stringify({ message: { content: 'chào' } }),
        JSON.stringify({ message: { content: '', tool_calls: [{ function: { name: 'get_goals_progress', arguments: { a: 1 } } }] } }),
        JSON.stringify({ done: true, done_reason: 'stop' }),
      ]),
    );
    vi.stubGlobal('fetch', fetchMock);

    const chunks = await collect(provider.chatStream({ messages: [{ role: 'user', content: 'hi' }], signal: signal() }));
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body).toMatchObject({ think: false, stream: true, options: { num_ctx: 4_096, num_gpu: 0 } });

    expect(chunks.filter((c) => c.type === 'text').map((c) => (c as { text: string }).text).join('')).toBe('Xin chào');
    const call = chunks.find((c) => c.type === 'tool_call');
    expect(call).toMatchObject({ call: { name: 'get_goals_progress', arguments: { a: 1 } } });
  });

  it('lỗi trong luồng thành LlmError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => streamResponse([JSON.stringify({ error: 'model not found' })])));
    await expect(collect(provider.chatStream({ messages: [], signal: signal() }))).rejects.toBeInstanceOf(LlmError);
  });
});

describe('OpenAI-compatible', () => {
  const provider = new OpenAiCompatibleProvider({
    baseUrl: 'https://llm.test/v1',
    apiKey: 'sk-test',
    model: 'gpt-test',
    embeddingModel: null,
    timeoutMs: 5_000,
  });

  it('gom mẩu đối số công cụ theo index và gửi khoá qua header', async () => {
    const sse = (payload: unknown) => `data: ${JSON.stringify(payload)}`;
    const fetchMock = vi.fn(async () =>
      streamResponse([
        sse({ choices: [{ delta: { content: 'Để mình xem' } }] }),
        sse({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'get_learning_summary', arguments: '{"ran' } }] } }] }),
        sse({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'ge":"day"}' } }] } }] }),
        sse({ choices: [{ delta: {}, finish_reason: 'tool_calls' }] }),
        'data: [DONE]',
      ]),
    );
    vi.stubGlobal('fetch', fetchMock);

    const chunks = await collect(provider.chatStream({ messages: [{ role: 'user', content: 'hi' }], signal: signal() }));
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
    expect(chunks).toContainEqual({ type: 'text', text: 'Để mình xem' });
    expect(chunks).toContainEqual({
      type: 'tool_call',
      call: { id: 'c1', name: 'get_learning_summary', arguments: { range: 'day' }, rawArguments: undefined },
    });
    expect(chunks.at(-1)).toEqual({ type: 'end', finishReason: 'tool_calls' });
  });

  it('khoá sai trả AUTH, không thử lại, thông điệp không chứa khoá', async () => {
    const fetchMock = vi.fn(async () => new Response('invalid key sk-test', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);

    const error = await collect(provider.chatStream({ messages: [], signal: signal() })).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LlmError);
    expect((error as LlmError).code).toBe('AUTH');
    expect((error as LlmError).message).not.toContain('sk-test');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('5xx thì thử lại đúng một lần', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('boom', { status: 503 }))
      .mockResolvedValueOnce(streamResponse(['data: {"choices":[{"delta":{"content":"ok"}}]}', 'data: [DONE]']));
    vi.stubGlobal('fetch', fetchMock);

    const chunks = await collect(provider.chatStream({ messages: [], signal: signal() }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(chunks).toContainEqual({ type: 'text', text: 'ok' });
  });
});

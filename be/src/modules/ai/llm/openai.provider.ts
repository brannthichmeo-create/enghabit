import { abortError, parseArguments, postJson, readLines, withTimeout } from './llm-http.js';
import {
  LlmError,
  type LlmChatRequest,
  type LlmMessage,
  type LlmProvider,
  type LlmStreamChunk,
} from './llm.types.js';

export interface OpenAiOptions {
  /** Gốc có `/v1`, vd https://api.openai.com/v1 hoặc http://localhost:11434/v1 */
  baseUrl: string;
  apiKey: string | undefined;
  model: string;
  embeddingModel: string | null;
  timeoutMs: number;
}

/**
 * Mọi API theo chuẩn OpenAI Chat Completions: OpenAI, Groq, OpenRouter, Together, vLLM,
 * LM Studio, cả lớp tương thích của Ollama. Một provider phủ được hầu hết các dịch vụ.
 */
export class OpenAiCompatibleProvider implements LlmProvider {
  readonly name = 'openai';
  readonly model: string;
  readonly embeddingModel: string | null;

  constructor(private readonly options: OpenAiOptions) {
    this.model = options.model;
    this.embeddingModel = options.embeddingModel;
  }

  private headers(): Record<string, string> {
    return this.options.apiKey ? { Authorization: `Bearer ${this.options.apiKey}` } : {};
  }

  async *chatStream(request: LlmChatRequest): AsyncIterable<LlmStreamChunk> {
    const body = {
      model: this.model,
      stream: true,
      messages: request.messages.map(toOpenAiMessage),
      ...(request.tools?.length
        ? {
            tools: request.tools.map((tool) => ({
              type: 'function',
              function: { name: tool.name, description: tool.description, parameters: tool.parameters },
            })),
          }
        : {}),
      ...(request.maxTokens ? { max_tokens: request.maxTokens } : {}),
      ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
    };

    const response = await postJson(
      `${this.options.baseUrl}/chat/completions`,
      body,
      this.headers(),
      request.signal,
      this.options.timeoutMs,
    );

    // Đối số công cụ đến từng mẩu theo `index` — gom đủ rồi mới phát ra.
    const pending = new Map<number, { id: string; name: string; args: string }>();
    let finishReason: string | null = null;

    try {
      for await (const line of readLines(response.body)) {
        if (!line.startsWith('data:')) continue;
        const payload = line.slice('data:'.length).trim();
        if (payload === '[DONE]') break;

        const chunk = parseChunk(payload);
        const choice = chunk.choices?.[0];
        if (!choice) continue;

        if (choice.delta?.content) yield { type: 'text', text: choice.delta.content };

        for (const part of choice.delta?.tool_calls ?? []) {
          const index = part.index ?? 0;
          const current = pending.get(index) ?? { id: part.id ?? `call_${index}`, name: '', args: '' };
          if (part.id) current.id = part.id;
          if (part.function?.name) current.name += part.function.name;
          if (part.function?.arguments) current.args += part.function.arguments;
          pending.set(index, current);
        }
        if (choice.finish_reason) finishReason = choice.finish_reason;
      }
    } catch (error) {
      if (error instanceof LlmError) throw error;
      if (request.signal.aborted || (error as Error).name === 'AbortError' || (error as Error).name === 'TimeoutError') {
        throw abortError(request.signal);
      }
      throw new LlmError('UNAVAILABLE', 'Mất kết nối với nhà cung cấp mô hình giữa chừng');
    }

    for (const call of [...pending.entries()].sort(([a], [b]) => a - b).map(([, c]) => c)) {
      if (!call.name) continue;
      const parsed = parseArguments(call.args);
      yield { type: 'tool_call', call: { id: call.id, name: call.name, arguments: parsed.args, rawArguments: parsed.raw } };
    }
    yield { type: 'end', finishReason };
  }

  async embed(texts: string[], signal: AbortSignal): Promise<number[][]> {
    if (!this.embeddingModel) throw new LlmError('BAD_RESPONSE', 'Chưa cấu hình mô hình embedding');
    const response = await postJson(
      `${this.options.baseUrl}/embeddings`,
      { model: this.embeddingModel, input: texts },
      this.headers(),
      signal,
      this.options.timeoutMs,
    );
    const data = (await response.json()) as { data?: Array<{ embedding: number[]; index: number }> };
    if (!Array.isArray(data.data) || data.data.length !== texts.length) {
      throw new LlmError('BAD_RESPONSE', 'Nhà cung cấp trả embedding không đúng số lượng');
    }
    return [...data.data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
  }

  async ping(signal: AbortSignal): Promise<boolean> {
    try {
      const response = await fetch(`${this.options.baseUrl}/models`, {
        headers: this.headers(),
        signal: withTimeout(signal, 5_000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}

interface OpenAiChunk {
  choices?: Array<{
    delta?: {
      content?: string | null;
      tool_calls?: Array<{ index?: number; id?: string; function?: { name?: string; arguments?: string } }>;
    };
    finish_reason?: string | null;
  }>;
  error?: { message?: string };
}

function parseChunk(payload: string): OpenAiChunk {
  let chunk: OpenAiChunk;
  try {
    chunk = JSON.parse(payload) as OpenAiChunk;
  } catch {
    throw new LlmError('BAD_RESPONSE', 'Nhà cung cấp trả dữ liệu không đọc được');
  }
  if (chunk.error) throw new LlmError('BAD_RESPONSE', `Nhà cung cấp: ${String(chunk.error.message).slice(0, 200)}`);
  return chunk;
}

function toOpenAiMessage(message: LlmMessage): Record<string, unknown> {
  switch (message.role) {
    case 'assistant':
      return {
        role: 'assistant',
        content: message.content || null,
        ...(message.toolCalls?.length
          ? {
              tool_calls: message.toolCalls.map((c) => ({
                id: c.id,
                type: 'function',
                function: { name: c.name, arguments: JSON.stringify(c.arguments) },
              })),
            }
          : {}),
      };
    case 'tool':
      return { role: 'tool', content: message.content, tool_call_id: message.toolCallId };
    default:
      return { role: message.role, content: message.content };
  }
}

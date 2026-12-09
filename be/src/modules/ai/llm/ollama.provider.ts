import crypto from 'node:crypto';
import { abortError, parseArguments, postJson, readLines, withTimeout } from './llm-http.js';
import {
  LlmError,
  type LlmChatRequest,
  type LlmMessage,
  type LlmProvider,
  type LlmStreamChunk,
} from './llm.types.js';

export interface OllamaOptions {
  baseUrl: string;
  model: string;
  embeddingModel: string | null;
  timeoutMs: number;
  contextTokens: number;
  numGpu?: number;
}

/**
 * Ollama, gọi API gốc `/api/chat` chứ không qua lớp tương thích OpenAI: chỉ API gốc tắt
 * được chế độ "suy nghĩ" (`think: false`) và đặt được `num_ctx`. Để mặc định thì mô hình
 * mở cửa sổ ngữ cảnh tối đa của nó (có mô hình tới 256K token) và hết bộ nhớ ngay lúc nạp.
 */
export class OllamaProvider implements LlmProvider {
  readonly name = 'ollama';
  readonly model: string;
  readonly embeddingModel: string | null;

  constructor(private readonly options: OllamaOptions) {
    this.model = options.model;
    this.embeddingModel = options.embeddingModel;
  }

  async *chatStream(request: LlmChatRequest): AsyncIterable<LlmStreamChunk> {
    const body = {
      model: this.model,
      stream: true,
      think: false,
      messages: request.messages.map(toOllamaMessage),
      ...(request.tools?.length
        ? {
            tools: request.tools.map((tool) => ({
              type: 'function',
              function: { name: tool.name, description: tool.description, parameters: tool.parameters },
            })),
          }
        : {}),
      options: {
        num_ctx: this.options.contextTokens,
        ...(request.maxTokens ? { num_predict: request.maxTokens } : {}),
        ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
        ...(this.options.numGpu !== undefined ? { num_gpu: this.options.numGpu } : {}),
      },
    };

    const response = await postJson(
      `${this.options.baseUrl}/api/chat`,
      body,
      {},
      request.signal,
      this.options.timeoutMs,
    );

    let finishReason: string | null = null;
    try {
      for await (const line of readLines(response.body)) {
        const chunk = parseLine(line);
        if (chunk.error) throw new LlmError('BAD_RESPONSE', `Ollama: ${String(chunk.error).slice(0, 200)}`);

        const content = chunk.message?.content;
        if (content) yield { type: 'text', text: content };

        for (const call of chunk.message?.tool_calls ?? []) {
          const name = call.function?.name;
          if (!name) continue;
          const parsed = parseArguments(call.function?.arguments);
          yield {
            type: 'tool_call',
            call: { id: call.id ?? crypto.randomUUID(), name, arguments: parsed.args, rawArguments: parsed.raw },
          };
        }

        if (chunk.done) finishReason = chunk.done_reason ?? 'stop';
      }
    } catch (error) {
      if (error instanceof LlmError) throw error;
      if (request.signal.aborted || (error as Error).name === 'AbortError' || (error as Error).name === 'TimeoutError') {
        throw abortError(request.signal);
      }
      throw new LlmError('UNAVAILABLE', 'Mất kết nối với Ollama giữa chừng');
    }
    yield { type: 'end', finishReason };
  }

  async embed(texts: string[], signal: AbortSignal): Promise<number[][]> {
    if (!this.embeddingModel) throw new LlmError('BAD_RESPONSE', 'Chưa cấu hình mô hình embedding');
    const response = await postJson(
      `${this.options.baseUrl}/api/embed`,
      { model: this.embeddingModel, input: texts },
      {},
      signal,
      this.options.timeoutMs,
    );
    const data = (await response.json()) as { embeddings?: number[][] };
    if (!Array.isArray(data.embeddings) || data.embeddings.length !== texts.length) {
      throw new LlmError('BAD_RESPONSE', 'Ollama trả embedding không đúng số lượng');
    }
    return data.embeddings;
  }

  async ping(signal: AbortSignal): Promise<boolean> {
    try {
      const response = await fetch(`${this.options.baseUrl}/api/tags`, { signal: withTimeout(signal, 5_000) });
      return response.ok;
    } catch {
      return false;
    }
  }
}

interface OllamaChunk {
  message?: {
    content?: string;
    tool_calls?: Array<{ id?: string; function?: { name?: string; arguments?: unknown } }>;
  };
  done?: boolean;
  done_reason?: string;
  error?: unknown;
}

function parseLine(line: string): OllamaChunk {
  try {
    return JSON.parse(line) as OllamaChunk;
  } catch {
    throw new LlmError('BAD_RESPONSE', 'Ollama trả dữ liệu không đọc được');
  }
}

function toOllamaMessage(message: LlmMessage): Record<string, unknown> {
  switch (message.role) {
    case 'assistant':
      return {
        role: 'assistant',
        content: message.content,
        ...(message.toolCalls?.length
          ? { tool_calls: message.toolCalls.map((c) => ({ function: { name: c.name, arguments: c.arguments } })) }
          : {}),
      };
    case 'tool':
      return { role: 'tool', content: message.content, tool_name: message.name };
    default:
      return { role: message.role, content: message.content };
  }
}

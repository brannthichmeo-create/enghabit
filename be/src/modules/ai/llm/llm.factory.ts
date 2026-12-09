import { env } from '../../../config/env.js';
import { OllamaProvider } from './ollama.provider.js';
import { OpenAiCompatibleProvider } from './openai.provider.js';
import type { LlmProvider } from './llm.types.js';

/**
 * Chọn provider theo biến môi trường. Trả `null` khi chưa cấu hình — trợ lý báo "chưa
 * sẵn sàng" chứ không làm hỏng việc khởi động server: thiếu mô hình không phải lý do
 * để cả hệ thống học tập ngừng chạy.
 */
let cached: LlmProvider | null | undefined;

export function getLlmProvider(): LlmProvider | null {
  if (cached !== undefined) return cached;
  cached = createProvider();
  return cached;
}

/** Chỉ dùng trong test. */
export function setLlmProviderForTest(provider: LlmProvider | null | undefined): void {
  cached = provider;
}

function createProvider(): LlmProvider | null {
  const embeddingModel = env.LLM_EMBEDDING_MODEL?.trim() || null;

  switch (env.LLM_PROVIDER) {
    case 'ollama':
      if (!env.LLM_MODEL) return null;
      return new OllamaProvider({
        baseUrl: trimSlash(env.LLM_BASE_URL ?? 'http://localhost:11434'),
        model: env.LLM_MODEL,
        embeddingModel,
        timeoutMs: env.LLM_TIMEOUT_MS,
        contextTokens: env.LLM_CONTEXT_TOKENS,
        numGpu: env.OLLAMA_NUM_GPU,
      });
    case 'openai':
      if (!env.LLM_MODEL) return null;
      return new OpenAiCompatibleProvider({
        baseUrl: trimSlash(env.LLM_BASE_URL ?? 'https://api.openai.com/v1'),
        apiKey: env.LLM_API_KEY,
        model: env.LLM_MODEL,
        embeddingModel,
        timeoutMs: env.LLM_TIMEOUT_MS,
      });
    default:
      return null;
  }
}

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

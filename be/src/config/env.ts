import 'dotenv/config';
import { z } from 'zod';

/**
 * Validate biến môi trường ngay khi khởi động.
 * Thiếu/sai biến sẽ làm app dừng với thông báo rõ ràng, thay vì lỗi khó hiểu lúc chạy.
 */
/**
 * Biến khai báo nhưng để trống (`OLLAMA_NUM_GPU=`) coi như không khai báo. Thiếu bước này
 * thì `z.coerce.number()` biến chuỗi rỗng thành 0 — lặng lẽ ép Ollama chạy CPU — và
 * `.url()` từ chối cả file .env.example chép nguyên văn.
 */
function blankAsUnset<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess((value) => (value === '' ? undefined : value), schema.optional());
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),

  DATABASE_URL: z.string().min(1, 'Thiếu DATABASE_URL — xem be/.env.example'),

  CORS_ORIGIN: z.string().default('http://localhost:5180'),

  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET phải dài ít nhất 16 ký tự'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET phải dài ít nhất 16 ký tự'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),

  ONESIGNAL_APP_ID: z.string().optional(),
  ONESIGNAL_API_KEY: z.string().optional(),

  ENABLE_REMINDER_JOB: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  /*
    Trợ lý AI — nhà cung cấp mô hình ngôn ngữ. `none` (mặc định) nghĩa là chưa cấu hình:
    tính năng vẫn bật/tắt được ở /admin/features, nhưng trợ lý trả lời "chưa sẵn sàng"
    thay vì làm sập server lúc khởi động. Xem docs/tro-ly-ai.md.
  */
  LLM_PROVIDER: z.enum(['none', 'ollama', 'openai']).default('none'),
  /** Ollama: http://localhost:11434. OpenAI-compatible: gốc có /v1, vd https://api.openai.com/v1 */
  LLM_BASE_URL: blankAsUnset(z.string().url()),
  LLM_API_KEY: blankAsUnset(z.string()),
  LLM_MODEL: blankAsUnset(z.string()),
  /** Mô hình embedding cho RAG. Bỏ trống thì tìm tài liệu chỉ bằng BM25. */
  LLM_EMBEDDING_MODEL: blankAsUnset(z.string()),
  LLM_TIMEOUT_MS: z.coerce.number().int().min(5_000).max(600_000).default(120_000),
  LLM_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(128).max(8_192).default(1_024),
  /** Cửa sổ ngữ cảnh dành cho một lượt gọi — lịch sử hội thoại bị cắt cho vừa. */
  LLM_CONTEXT_TOKENS: z.coerce.number().int().min(2_048).max(200_000).default(8_192),
  LLM_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.3),
  /** Chỉ Ollama: số lớp đưa lên GPU. 0 = chạy hẳn trên CPU (máy thiếu VRAM). */
  OLLAMA_NUM_GPU: blankAsUnset(z.coerce.number().int().min(0)),
  /** Trần số câu hỏi mỗi người mỗi phút / mỗi ngày. */
  AI_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(6),
  AI_RATE_LIMIT_PER_DAY: z.coerce.number().int().min(1).default(150),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  throw new Error(`Cấu hình môi trường không hợp lệ:\n${issues}`);
}

export const env = parsed.data;

export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';

/** Cảnh báo sớm về lỗi cấu hình DB hay gặp nhất (xem CLAUDE.md). */
if (!env.DATABASE_URL.includes('connection_limit')) {
  // eslint-disable-next-line no-console
  console.warn(
    '[cảnh báo] DATABASE_URL chưa có connection_limit. MySQL free tier dễ hết kết nối — xem be/.env.example',
  );
}

import { defineConfig } from 'vitest/config';

/**
 * Biến môi trường cho test.
 *
 * `src/config/env.ts` kiểm tra biến môi trường ngay lúc được import và ném lỗi nếu thiếu.
 * Máy dev có `be/.env` nên không thấy gì; CI không có file đó (và không được có — không
 * commit secret), nên mọi file test nào import tới `env.ts`, dù gián tiếp, sập ngay lúc nạp.
 * CI đỏ ở bước Test vì đúng lý do này.
 *
 * Giá trị ở đây là GIẢ và được đặt TRƯỚC khi `dotenv` đọc `be/.env` — dotenv không ghi đè
 * biến đã có — nên test trên máy dev cũng không bao giờ trỏ vào database thật. Test đơn vị
 * không được cần database; cần thì đó là test tích hợp và phải có môi trường riêng.
 */
export default defineConfig({
  test: {
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'mysql://test:test@127.0.0.1:3306/enghabit_test?connection_limit=1',
      JWT_ACCESS_SECRET: 'test-access-secret-khong-dung-that',
      JWT_REFRESH_SECRET: 'test-refresh-secret-khong-dung-that',
      ENABLE_REMINDER_JOB: 'false',
      LLM_PROVIDER: 'none',
    },
  },
});

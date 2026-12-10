import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { assertDatabaseConnection, disconnectPrisma } from './lib/prisma.js';
import { startReminderJob } from './jobs/reminder.job.js';
import { startStreakFreezeJob } from './jobs/streak-freeze.job.js';
import { ensurePublicIds } from './modules/friends/friends.service.js';
import { syncKnowledge } from './modules/ai/rag/knowledge.service.js';
import { seedShopCatalog } from './modules/shop/shop.catalog.js';
import { prisma } from './lib/prisma.js';
import { attachRealtime } from './lib/realtime.js';
import { registerChatSocket } from './modules/chat/chat.socket.js';

async function main(): Promise<void> {
  // Kiểm tra DB trước khi mở cổng — fail sớm với thông báo rõ ràng.
  await assertDatabaseConnection();
  logger.info('Kết nối MySQL thành công');
  await ensurePublicIds();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`API đang chạy tại http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  // Socket.IO dùng chung cổng với API (đường /socket.io) — Vite proxy chỉ cần trỏ một chỗ.
  attachRealtime(server);
  registerChatSocket();

  /*
    Đồng bộ kho tri thức của trợ lý AI SAU khi đã mở cổng và không chờ: lỗi ở đây (tệp
    hỏng, mô hình embedding chưa chạy) chỉ làm trợ lý thiếu tài liệu, không được làm cả
    API ngừng phục vụ.
  */
  void syncKnowledge()
    .then((r) => logger.info(r, '[ai] Đã đồng bộ kho tri thức'))
    .catch((error: unknown) => logger.warn({ err: (error as Error).message }, '[ai] Không đồng bộ được kho tri thức'));

  /*
    Nạp danh mục cửa hàng (loại + vật phẩm + ảnh tự vẽ) còn thiếu, cùng cách với kho tri
    thức: sau khi mở cổng, không chờ, lỗi chỉ ghi log. Máy vừa `git pull` bản có loại vật
    phẩm mới thì khởi động lại backend là đủ — hook sau pull cố ý không chạy seed. Có đường
    nhanh (đủ rồi thì thoát sau vài câu đếm) và không ghi đè giá quản trị viên đã sửa.
  */
  void seedShopCatalog(prisma).catch((error: unknown) => logger.warn({ err: (error as Error).message }, '[shop] Không nạp được danh mục cửa hàng'));

  if (env.ENABLE_REMINDER_JOB) startReminderJob();

  // Đi chung công tắc với job nhắc nhở: cả hai đều là cron nền, môi trường nào tắt
  // cron thì phải tắt cả hai, nếu không sẽ có nơi chạy nửa vời.
  if (env.ENABLE_REMINDER_JOB) startStreakFreezeJob();

  const shutdown = (signal: string): void => {
    logger.info({ signal }, 'Đang tắt server...');
    server.close(() => {
      void disconnectPrisma().then(() => process.exit(0));
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((error: unknown) => {
  logger.error({ err: error }, 'Không khởi động được server');
  process.exit(1);
});

import { syncKnowledge } from '../modules/ai/rag/knowledge.service.js';
import { disconnectPrisma } from '../lib/prisma.js';

/**
 * Đồng bộ kho tri thức của trợ lý AI (be/knowledge → bảng ai_knowledge_chunks) ngay,
 * không chờ server khởi động lại. Chạy: pnpm --filter @enghabit/be db:ai-index
 */
async function main(): Promise<void> {
  const result = await syncKnowledge();
  // eslint-disable-next-line no-console
  console.log(
    `Kho tri thức: ${result.total} đoạn (thêm ${result.added}, xoá ${result.removed}, tính embedding ${result.embedded}).`,
  );
}

main()
  .catch((error: unknown) => {
    // eslint-disable-next-line no-console
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => void disconnectPrisma());

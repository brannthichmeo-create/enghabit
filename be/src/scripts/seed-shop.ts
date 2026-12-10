import { prisma } from '../lib/prisma.js';
import { seedShopCatalog } from '../modules/shop/shop.catalog.js';

/**
 * Nạp danh mục cửa hàng vào DB đang trỏ tới.
 *
 *   pnpm --filter @enghabit/be db:seed-shop
 *
 * Thường KHÔNG phải chạy tay: `server.ts` đã gọi `seedShopCatalog` mỗi lần khởi động.
 * Script còn lại để nạp ngay vào DB mà không phải bật server, và in ra đã thêm những gì.
 *
 * `--soft`: lỗi chỉ ghi log rồi thoát với mã 0 — dùng khi nối script này sau một lệnh
 * khác bằng `&&` mà không muốn nó chặn lệnh phía sau.
 */

async function main(): Promise<void> {
  /*
    In HOST đang ghi vào, không in cả chuỗi kết nối vì trong đó có mật khẩu.

    Cần dòng này vì script chạy được lên cả dev lẫn production, chỉ khác biến môi trường —
    nạp nhầm chỗ là chuyện dễ xảy ra nhất khi dùng nó bằng tay.
  */
  const host = process.env.DATABASE_URL?.replace(/^.*@/, '').replace(/\?.*$/, '') ?? '(chưa đặt)';
  console.log(`Nạp danh mục cửa hàng vào: ${host}`);

  const result = await seedShopCatalog(prisma);

  if (result.skipped) {
    console.log(`  Đã có đủ danh mục (${result.keptItems} vật phẩm) — không làm gì.`);
    return;
  }

  const types = Object.entries(result.typeIds).map(([slug, id]) => `${slug} (id ${id})`);
  console.log(`  Loại vật phẩm: ${types.join(', ')}`);
  console.log(`  Thêm mới: ${result.createdItems} vật phẩm, ${result.createdImages} ảnh`);
  console.log(`  Đã có sẵn, giữ nguyên: ${result.keptItems} vật phẩm`);
}

const soft = process.argv.includes('--soft');

main()
  .catch((error: unknown) => {
    console.error('Nạp danh mục cửa hàng lỗi:', error);
    // Chạy tay thì phải đỏ để người gõ lệnh biết; `--soft` thì không kéo lệnh sau sập theo.
    process.exit(soft ? 0 : 1);
  })
  .finally(() => void prisma.$disconnect());

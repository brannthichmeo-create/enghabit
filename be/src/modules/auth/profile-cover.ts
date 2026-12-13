import type { Response } from 'express';
import { parseProfileCoverDataUrl } from '@enghabit/shared';
import type { UserCover } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { BadRequestError, NotFoundError } from '../../common/errors/app-error.js';

/**
 * Ảnh bìa trang cá nhân — lưu, gỡ, đọc, trả ảnh. Dùng chung cho `/auth/me/cover` (ảnh của
 * chính mình, mọi vai trò) và `/friends/users/:publicId/cover` (xem hồ sơ người khác).
 * Ai được xem ảnh của ai do nơi gọi kiểm tra trước — ở `friends` là đúng luật của
 * `getProfile`, để ảnh bìa không bao giờ lộ ra ở chỗ hồ sơ không lộ.
 *
 * Endpoint ảnh CẦN token (như ảnh bìa bộ thẻ, khác ảnh vật phẩm cửa hàng): đây là ảnh do
 * người dùng tải lên, mở công khai là ai đoán được id cũng xem được.
 */

/** Lưu ảnh bìa (đã cắt ở client). Kiểm lại ở server vì API gọi thẳng được. */
export async function saveProfileCover(userId: number, dataUrl: string): Promise<void> {
  const parsed = parseProfileCoverDataUrl(dataUrl);
  if (!parsed.ok) throw new BadRequestError(parsed.reason);

  const data = Buffer.from(parsed.base64, 'base64');
  await prisma.userCover.upsert({
    where: { userId },
    create: { userId, data, mimeType: parsed.mimeType },
    update: { data, mimeType: parsed.mimeType },
  });
}

/** deleteMany: gỡ khi chưa từng đặt là không có gì để làm, không phải lỗi 500. */
export async function removeProfileCover(userId: number): Promise<void> {
  await prisma.userCover.deleteMany({ where: { userId } });
}

/** Mốc cập nhật ảnh bìa (không kéo blob) — để dựng URL `?v=` cho hồ sơ người khác. */
export async function profileCoverStamp(userId: number): Promise<Date | null> {
  const cover = await prisma.userCover.findUnique({ where: { userId }, select: { updatedAt: true } });
  return cover?.updatedAt ?? null;
}

export async function getProfileCover(userId: number): Promise<UserCover> {
  const cover = await prisma.userCover.findUnique({ where: { userId } });
  if (!cover) throw new NotFoundError('Chưa có ảnh bìa');
  return cover;
}

/**
 * Trả ảnh. `private`: proxy dùng chung không được giữ ảnh của người dùng.
 *
 * `versioned` = URL mang `?v=<updatedAt>` (hồ sơ người khác) nên cache dài hạn được; URL
 * không đổi theo ảnh (`/auth/me/cover`) thì `no-cache` — trình duyệt hỏi lại mỗi lần,
 * Express tự gắn ETag nên ảnh không đổi chỉ tốn một phản hồi 304.
 */
export function sendProfileCover(
  res: Response,
  cover: Pick<UserCover, 'data' | 'mimeType'>,
  versioned: boolean,
): void {
  res.setHeader('Cache-Control', versioned ? 'private, max-age=31536000, immutable' : 'private, no-cache');
  res.setHeader('Content-Type', cover.mimeType);
  // Prisma 6 trả Bytes là Uint8Array; `res.send` chỉ gửi thô khi nhận Buffer (xem library.cover.ts).
  res.send(Buffer.from(cover.data.buffer, cover.data.byteOffset, cover.data.byteLength));
}

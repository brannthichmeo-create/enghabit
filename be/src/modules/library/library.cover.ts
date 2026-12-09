import type { Response } from 'express';
import {
  coverCropSchema,
  parseStudySetCoverDataUrl,
  type CoverCrop,
  type StudySetCoverCrops,
  type StudySetCoverInput,
} from '@enghabit/shared';
import type { Prisma, StudySetCover } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { BadRequestError, NotFoundError } from '../../common/errors/app-error.js';

/**
 * Ảnh bìa bộ thẻ — lưu, gỡ, trả ảnh. Dùng chung cho Thư viện (chủ bộ thẻ) và màn Nội dung
 * học tập của quản trị viên (bộ "Hệ thống"). Ai được làm gì do nơi gọi kiểm tra trước:
 * `findOwnedSet`/`findReadableSet` ở Thư viện, `getTopic` ở khu quản trị.
 *
 * Lưu MỘT ảnh gốc + HAI vùng cắt (màn chi tiết, thẻ ở danh sách) — xem
 * `STUDY_SET_COVER_ASPECT` ở shared. Ảnh KHÔNG đi kèm danh sách bộ thẻ: danh sách chỉ mang
 * `coverUrl` có `?v=<updatedAt>` cùng hai vùng cắt, ảnh tải qua endpoint riêng.
 *
 * Endpoint ảnh CẦN token (khác ảnh vật phẩm cửa hàng): bộ riêng tư cũng có ảnh bìa, mở
 * công khai là ai đoán được id cũng xem được ảnh của bộ riêng tư.
 */

/** Chỉ đọc mốc cập nhật và vùng cắt, không kéo blob. Gắn vào `include` của truy vấn danh sách. */
export const COVER_STAMP_INCLUDE = {
  cover: { select: { updatedAt: true, detailCrop: true, cardCrop: true } },
} satisfies Prisma.TopicInclude;

type CoverStamp = { updatedAt: Date; detailCrop: Prisma.JsonValue; cardCrop: Prisma.JsonValue };

export const LIBRARY_COVER_BASE = '/library/sets';
export const ADMIN_COVER_BASE = '/topics';

/** Đường dẫn ảnh DƯỚI GỐC API (`/library/sets/1/cover?v=…`). FE tự ghép với API_BASE_URL. */
export function coverUrlFor(basePath: string, setId: number, cover: CoverStamp | null | undefined): string | null {
  if (!cover) return null;
  // `-2`: bản đầu gửi ảnh dưới dạng JSON (xem `sendCover`) và trình duyệt đã cache bản hỏng
  // đó `immutable` một năm theo đúng URL cũ. Đổi hậu tố là mọi URL đổi theo, cache cũ bị bỏ.
  return `${basePath}/${setId}/cover?v=${cover.updatedAt.getTime()}-2`;
}

/** Hai vùng cắt để gửi kèm danh sách. Dữ liệu JSON lạ trong DB thì coi như chưa cắt (cắt giữa). */
export function coverCropsFor(cover: CoverStamp | null | undefined): StudySetCoverCrops | null {
  if (!cover) return null;
  return { detail: readCrop(cover.detailCrop), card: readCrop(cover.cardCrop) };
}

function readCrop(value: Prisma.JsonValue): CoverCrop | null {
  const parsed = coverCropSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * Lưu ảnh bìa và/hoặc vùng cắt. Không có `imageDataUrl` là chỉ chỉnh vùng cắt của ảnh
 * đang có — bộ chưa có ảnh thì không có gì để cắt (400).
 *
 * Trả về `true` nếu trước đó đã có ảnh — để nhật ký quản trị ghi đúng "từ → tới".
 */
export async function saveCover(setId: number, input: StudySetCoverInput): Promise<boolean> {
  const crops = { detailCrop: input.detailCrop, cardCrop: input.cardCrop };
  const existing = await prisma.studySetCover.findUnique({ where: { topicId: setId }, select: { topicId: true } });

  if (!input.imageDataUrl) {
    if (!existing) throw new BadRequestError('Bộ thẻ chưa có ảnh bìa để chỉnh');
    await prisma.studySetCover.update({ where: { topicId: setId }, data: crops });
    return true;
  }

  const parsed = parseStudySetCoverDataUrl(input.imageDataUrl);
  if (!parsed.ok) throw new BadRequestError(parsed.reason);

  const data = Buffer.from(parsed.base64, 'base64');
  await prisma.studySetCover.upsert({
    where: { topicId: setId },
    create: { topicId: setId, data, mimeType: parsed.mimeType, ...crops },
    update: { data, mimeType: parsed.mimeType, ...crops },
  });
  return Boolean(existing);
}

/** Gỡ ảnh bìa. Trả về `true` nếu thật sự có ảnh để gỡ — không có thì không ghi nhật ký. */
export async function removeCover(setId: number): Promise<boolean> {
  const { count } = await prisma.studySetCover.deleteMany({ where: { topicId: setId } });
  return count > 0;
}

export async function getCover(setId: number): Promise<StudySetCover> {
  const cover = await prisma.studySetCover.findUnique({ where: { topicId: setId } });
  if (!cover) throw new NotFoundError('Bộ thẻ chưa có ảnh bìa');
  return cover;
}

/**
 * Trả ảnh. Cache `private` (ảnh có thể thuộc bộ riêng tư — proxy dùng chung không được
 * giữ), nhưng dài hạn vì URL mang `?v=`: đổi ảnh là đổi URL.
 */
export function sendCover(res: Response, cover: StudySetCover): void {
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.setHeader('Content-Type', cover.mimeType);
  // Prisma 6 trả cột Bytes là Uint8Array, KHÔNG phải Buffer. `res.send` chỉ gửi thô khi
  // nhận Buffer; gặp Uint8Array nó coi là object và trả JSON `{"0":255,...}` — ảnh vỡ
  // mà status vẫn 200. Bọc lại bằng Buffer.from (không chép, dùng chung vùng nhớ).
  res.send(Buffer.from(cover.data.buffer, cover.data.byteOffset, cover.data.byteLength));
}

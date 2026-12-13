import { parseProfileCoverDataUrl } from '@enghabit/shared';
import { GroupVisibility } from '@enghabit/shared';
import type { GroupCover } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { BadRequestError, NotFoundError } from '../../common/errors/app-error.js';

/**
 * Ảnh bìa nhóm — lưu, gỡ, đọc. Cùng luật với ảnh bìa trang cá nhân (`auth/profile-cover`):
 * client cắt sẵn, server kiểm lại, ảnh tải qua endpoint CÓ token.
 * Quyền ghi (trưởng nhóm, nhóm không bị chặn) do group.service kiểm trước khi gọi.
 */

export async function saveGroupCover(groupId: number, dataUrl: string): Promise<void> {
  const parsed = parseProfileCoverDataUrl(dataUrl);
  if (!parsed.ok) throw new BadRequestError(parsed.reason);

  const data = Buffer.from(parsed.base64, 'base64');
  await prisma.groupCover.upsert({
    where: { groupId },
    create: { groupId, data, mimeType: parsed.mimeType },
    update: { data, mimeType: parsed.mimeType },
  });
}

export async function removeGroupCover(groupId: number): Promise<void> {
  await prisma.groupCover.deleteMany({ where: { groupId } });
}

/**
 * Đọc ảnh, chỉ khi người gọi được thấy thẻ nhóm này ở đâu đó: nhóm công khai, mình là
 * thành viên, mình đã gửi yêu cầu vào, hoặc biết đúng mã nhóm. Nhóm bị chặn thì không ai
 * xem được. Không đủ quyền trả 404 để không lộ nhóm riêng tư có ảnh hay không.
 */
export async function getGroupCover(
  groupId: number,
  userId: number,
  code: string | null,
): Promise<GroupCover> {
  const cover = await prisma.groupCover.findFirst({
    where: {
      groupId,
      group: {
        blockedAt: null,
        OR: [
          { visibility: GroupVisibility.PUBLIC },
          { members: { some: { userId } } },
          { joinRequests: { some: { userId } } },
          ...(code ? [{ code }] : []),
        ],
      },
    },
  });
  if (!cover) throw new NotFoundError('Chưa có ảnh bìa');
  return cover;
}

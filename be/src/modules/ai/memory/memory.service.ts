import type { AiMemoryDto, AiMemoryKind } from '@enghabit/shared';
import { prisma } from '../../../lib/prisma.js';
import { NotFoundError } from '../../../common/errors/app-error.js';

/**
 * Bộ nhớ dài hạn của trợ lý — chỉ chứa điều người học TỰ yêu cầu ghi nhớ.
 *
 * Tách khỏi hồ sơ tài khoản (`users`): hồ sơ là dữ liệu người dùng khai và hệ thống tin,
 * còn đây là ghi chú của trợ lý — người học xoá bất cứ lúc nào ở màn Trợ lý AI mà không
 * ảnh hưởng tài khoản.
 */

/** Trần số ghi nhớ mỗi người — đủ cho trình độ, mục tiêu, vài sở thích; không thành nhật ký. */
export const MAX_MEMORIES = 20;

export async function listMemories(userId: number): Promise<AiMemoryDto[]> {
  const rows = await prisma.aiLearnerMemory.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
  return rows.map((r) => ({ id: r.id, kind: r.kind as AiMemoryKind, content: r.content, createdAt: r.createdAt.toISOString() }));
}

export async function addMemory(
  userId: number,
  kind: AiMemoryKind,
  content: string,
): Promise<{ daLuu: boolean; lyDo?: string }> {
  const existing = await prisma.aiLearnerMemory.findMany({ where: { userId }, select: { content: true } });
  if (existing.some((m) => m.content.trim().toLowerCase() === content.trim().toLowerCase())) {
    return { daLuu: false, lyDo: 'Đã ghi nhớ điều này từ trước' };
  }
  if (existing.length >= MAX_MEMORIES) {
    return { daLuu: false, lyDo: `Đã đủ ${MAX_MEMORIES} ghi nhớ — người dùng cần xoá bớt ở màn Trợ lý AI` };
  }
  await prisma.aiLearnerMemory.create({ data: { userId, kind, content: content.trim() } });
  return { daLuu: true };
}

export async function deleteMemory(userId: number, memoryId: number): Promise<void> {
  // Lọc theo cả userId: id của người khác cho kết quả "không tìm thấy", không lộ là có tồn tại.
  const { count } = await prisma.aiLearnerMemory.deleteMany({ where: { id: memoryId, userId } });
  if (count === 0) throw new NotFoundError('Không tìm thấy ghi nhớ');
}

export async function clearMemories(userId: number): Promise<void> {
  await prisma.aiLearnerMemory.deleteMany({ where: { userId } });
}

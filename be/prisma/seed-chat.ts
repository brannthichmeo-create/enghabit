import { randomInt } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { pngChunk } from '../src/modules/shop/shop.mascot-image.js';
import { COMMUNITY_MEMBERS } from './seed-data/community.js';
import { CHAT_USERS, CONVERSATIONS, FRIENDSHIPS, SAMPLE_TEXT_FILE } from './seed-data/chat.js';

/**
 * Dữ liệu mẫu cho Bạn bè và Trò chuyện — IDEMPOTENT.
 *
 *   pnpm --filter @enghabit/be db:seed-chat    # chỉ phần này, không đụng dữ liệu khác
 *   pnpm db:seed                               # seed đầy đủ cũng gọi phần này
 *
 * Chạy riêng được vì seed đầy đủ đặt lại nhiều dữ liệu mẫu khác; ở đây chỉ THÊM cái còn
 * thiếu: tài khoản chưa có thì tạo, quan hệ bạn bè chưa có thì tạo, cuộc trò chuyện chưa
 * có thì tạo kèm tin. Đã có thì giữ nguyên — kể cả tin bạn vừa nhắn thử.
 *
 * Bố cục dữ liệu và tài khoản nên đăng nhập: xem đầu seed-data/chat.ts.
 */

const PASSWORD = 'A1234567';
const TIMEZONE = 'Asia/Ho_Chi_Minh';
/** Cùng bảng chữ với mã bạn bè ở friends.service (bỏ I, O, 0, 1 dễ nhầm). */
const PUBLIC_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export async function seedChat(prisma: PrismaClient): Promise<void> {
  const people = await ensureUsers(prisma);
  const idOf = (email: string): number => {
    const id = people.get(email);
    if (id === undefined) throw new Error(`seed-chat: thiếu tài khoản ${email}`);
    return id;
  };

  let createdFriendships = 0;
  for (const seed of FRIENDSHIPS) {
    const requesterId = idOf(seed.from);
    const addresseeId = idOf(seed.to);
    const pairKey = pairKeyOf(requesterId, addresseeId);
    const exists = await prisma.friendship.findUnique({ where: { pairKey }, select: { id: true } });
    if (exists) continue;
    const at = minutesAgo(seed.daysAgo * 24 * 60);
    await prisma.friendship.create({
      data: {
        requesterId,
        addresseeId,
        pairKey,
        status: seed.accepted ? 'ACCEPTED' : 'PENDING',
        createdAt: at,
        acceptedAt: seed.accepted ? at : null,
      },
    });
    createdFriendships += 1;
  }

  let createdConversations = 0;
  let createdMessages = 0;
  for (const seed of CONVERSATIONS) {
    const aId = idOf(seed.a);
    const bId = idOf(seed.b);
    const pairKey = pairKeyOf(aId, bId);
    if (await prisma.chatConversation.findUnique({ where: { pairKey }, select: { id: true } })) continue;

    const ordered = [...seed.messages].sort((x, y) => y.minutesAgo - x.minutesAgo);
    const conversation = await prisma.chatConversation.create({
      data: { pairKey, createdAt: minutesAgo(ordered[0]?.minutesAgo ?? 0), members: { create: [{ userId: aId }, { userId: bId }] } },
      select: { id: true },
    });

    // Chèn TUẦN TỰ để id tăng đúng theo thời gian — khung chat xếp và phân trang theo id.
    const ids: Array<{ id: number; by: 'a' | 'b' }> = [];
    for (const message of ordered) {
      const created = await prisma.chatMessage.create({
        data: {
          conversationId: conversation.id,
          senderId: message.by === 'a' ? aId : bId,
          body: message.unsent ? '' : message.body,
          createdAt: minutesAgo(message.minutesAgo),
          unsentAt: message.unsent ? minutesAgo(message.minutesAgo - 1) : null,
        },
        select: { id: true },
      });
      for (const reaction of message.reactions ?? []) {
        await prisma.chatMessageReaction.create({
          data: { messageId: created.id, userId: reaction.by === 'a' ? aId : bId, reaction: reaction.reaction },
        });
      }
      if (message.attachment) {
        const file = message.attachment === 'image' ? sampleImage() : sampleText();
        await prisma.chatAttachment.create({ data: { messageId: created.id, ...file } });
      }
      ids.push({ id: created.id, by: message.by });
      createdMessages += 1;
    }

    /*
      Trạng thái đọc. `a` đọc tới trước `unreadForA` tin cuối của `b`; `b` đọc tới tin cuối
      (hoặc tới trước tin cuối của `a` nếu `seenByB = false`).
    */
    const lastId = ids[ids.length - 1]?.id ?? null;
    const fromB = ids.filter((m) => m.by === 'b');
    const unread = seed.unreadForA ?? 0;
    const aRead = unread > 0 ? (ids.filter((m) => m.id < fromB[fromB.length - unread]!.id).pop()?.id ?? null) : lastId;
    const lastFromA = ids.filter((m) => m.by === 'a').pop()?.id;
    const bRead =
      seed.seenByB === false && lastFromA ? (ids.filter((m) => m.id < lastFromA).pop()?.id ?? null) : lastId;

    await prisma.chatMember.update({
      where: { conversationId_userId: { conversationId: conversation.id, userId: aId } },
      data: { lastReadMessageId: aRead },
    });
    await prisma.chatMember.update({
      where: { conversationId_userId: { conversationId: conversation.id, userId: bId } },
      data: { lastReadMessageId: bRead },
    });
    createdConversations += 1;
  }

  console.log(
    `  Bạn bè & Trò chuyện: +${createdFriendships} quan hệ bạn bè, +${createdConversations} cuộc trò chuyện, +${createdMessages} tin`,
  );
}

/** Tạo tài khoản còn thiếu, cấp mã bạn bè cho ai chưa có. Trả về map email → id. */
async function ensureUsers(prisma: PrismaClient): Promise<Map<string, number>> {
  const wanted: Array<{ email: string; name: string }> = [
    { email: 'user@enghabit.com', name: 'Nguyễn Minh Anh' },
    ...COMMUNITY_MEMBERS.map((member) => ({ email: member.email, name: member.name })),
    ...CHAT_USERS,
  ];
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const people = new Map<string, number>();

  for (const person of wanted) {
    const user = await prisma.user.upsert({
      where: { email: person.email },
      update: {},
      create: {
        name: person.name,
        // Cùng quy tắc `usernameFromEmail` của seed.ts.
        username: person.email.split('@')[0]!.slice(0, 40).toLowerCase(),
        email: person.email,
        passwordHash,
        timezone: TIMEZONE,
        streak: { create: {} },
        notificationSetting: { create: {} },
      },
      select: { id: true, publicId: true },
    });
    // Không có mã bạn bè thì trang Bạn bè không mở được hồ sơ. Máy chủ cũng tự cấp lúc
    // khởi động, nhưng dữ liệu phải dùng được ngay cả khi chưa khởi động lại.
    if (!user.publicId) await assignPublicId(prisma, user.id);
    people.set(person.email, user.id);
  }
  return people;
}

async function assignPublicId(prisma: PrismaClient, userId: number): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const value = Array.from({ length: 8 }, () => PUBLIC_ID_ALPHABET[randomInt(PUBLIC_ID_ALPHABET.length)]).join('');
    try {
      await prisma.user.update({ where: { id: userId }, data: { publicId: value } });
      return;
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') continue;
      throw error;
    }
  }
}

/** Cùng định dạng `pair_key` với friends.service.friendshipPairKey. */
function pairKeyOf(a: number, b: number): string {
  return `${Math.min(a, b)}:${Math.max(a, b)}`;
}

function minutesAgo(minutes: number): Date {
  return new Date(Date.now() - minutes * 60 * 1000);
}

function sampleText() {
  const data = Buffer.from(SAMPLE_TEXT_FILE.content, 'utf8');
  return { data, mimeType: 'text/plain', fileName: SAMPLE_TEXT_FILE.fileName, sizeBytes: data.length };
}

/**
 * Ảnh mẫu do seed tự vẽ (cùng lý do với ảnh linh vật: không tải ảnh không rõ giấy phép):
 * bảy cột cao dần như biểu đồ số thẻ ôn mỗi ngày trong tuần, trên nền sáng.
 */
function sampleImage() {
  const width = 360;
  const height = 220;
  const bars = [40, 70, 55, 95, 120, 105, 150];
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 3 + 1);
    raw[row] = 0; // bộ lọc "None" cho từng dòng
    for (let x = 0; x < width; x += 1) {
      let rgb: [number, number, number] = [240, 245, 252];
      const slot = Math.floor((x - 30) / 44);
      const inBar = x >= 30 && slot < bars.length && (x - 30) % 44 < 30;
      if (inBar && height - 30 - y < bars[slot]! && y < height - 30) rgb = [96, 144, 207];
      if (y === height - 30 && x >= 20 && x < width - 20) rgb = [120, 130, 150];
      const at = row + 1 + x * 3;
      raw[at] = rgb[0];
      raw[at + 1] = rgb[1];
      raw[at + 2] = rgb[2];
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // 8 bit mỗi kênh
  header[9] = 2; // RGB
  const data = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  return { data, mimeType: 'image/png', fileName: 'lich-on-the-tuan-nay.png', sizeBytes: data.length };
}

// Chạy trực tiếp: `tsx prisma/seed-chat.ts`.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const prisma = new PrismaClient();
  console.log('Seed Bạn bè & Trò chuyện...');
  seedChat(prisma)
    .then(() => console.log('Xong. Đăng nhập user@enghabit.com hoặc mai.nguyen@enghabit.com / A1234567'))
    .catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => void prisma.$disconnect());
}

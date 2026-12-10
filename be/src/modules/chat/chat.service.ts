import {
  CHAT_ATTACHMENT_RULE,
  CHAT_PAGE_SIZE,
  ChatEvent,
  MAX_ATTACHMENTS_PER_MESSAGE,
  UserRole,
  UserStatus,
  isImageMime,
  parseAttachmentDataUrl,
  sanitizeFileName,
  isChatBackground,
  isChatReaction,
  DEFAULT_CHAT_BACKGROUND,
  type ChatAttachmentInfo,
  type ChatBackground,
  type ChatBackgroundEvent,
  type ChatConversationSummary,
  type ChatMessage,
  type ChatMessageEvent,
  type ChatMessagePage,
  type ChatMessageRefEvent,
  type ChatPeer,
  type ChatReaction,
  type ChatReactionEvent,
  type ChatReactionKey,
  type ChatReadEvent,
  type ChatSharedFile,
  type ChatSharedFileKind,
  type ChatThreadInfo,
  type SendChatMessageInput,
} from '@enghabit/shared';
import { prisma } from '../../lib/prisma.js';
import { emitToUser, isOnline } from '../../lib/realtime.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../common/errors/app-error.js';
import { avatarToDataUrl } from '../auth/avatar-data.js';
import { getEquippedFrameUrls } from '../shop/shop.frame.js';
import { friendshipPairKey } from '../friends/friends.service.js';

/**
 * Tin nhắn 1-1 giữa bạn bè. Đặc tả: docs/ke-hoach-tin-nhan.md.
 *
 * Cuộc trò chuyện được gọi theo ID NGƯỜI KIA (`/chat/users/:userId`), không theo id cuộc:
 * mỗi cặp chỉ có một cuộc, và nút "Nhắn tin" ở trang Bạn bè chỉ biết người, chưa biết cuộc.
 *
 * Bốn quy tắc:
 *  - GỬI cần đang là bạn bè (friendship ACCEPTED) và người kia còn hoạt động. ĐỌC chỉ cần
 *    là thành viên cuộc trò chuyện — huỷ kết bạn không xoá lịch sử, như Messenger.
 *  - Không ai ngoài hai người trong cuộc thấy được gì: thiếu quyền nhận 404, kể cả tệp.
 *  - KHÔNG ghi ActivityLog: nhắn tin không phải hoạt động học, ghi vào là "hi" một câu là
 *    giữ được chuỗi ngày học.
 *  - Hai kiểu "xoá" một tin, như Messenger: THU HỒI (chỉ tin của mình, mất với cả hai người —
 *    nội dung và tệp bị xoá thật, còn lại dòng giữ chỗ) và GỠ Ở PHÍA BẠN (tin bất kỳ, chỉ
 *    mình không thấy nữa — bảng `chat_message_hides`). Mọi lối đọc lọc `notHiddenBy`.
 *  - Ghi DB xong mới đẩy socket. Đẩy là phần phụ: socket hỏng thì người nhận vẫn thấy tin
 *    lúc tải lại, vì nguồn sự thật là bảng `chat_messages`.
 */

/** Mỗi tab của mục "Ảnh và tệp" chỉ hiện chừng này tệp gần nhất. */
const SHARED_FILES_LIMIT = 60;

/** Không bao giờ chọn cột `data` (blob) ngoài đúng `getAttachmentContent`. */
const ATTACHMENT_SELECT = { id: true, fileName: true, mimeType: true, sizeBytes: true } as const;

const MESSAGE_SELECT = {
  id: true,
  conversationId: true,
  senderId: true,
  body: true,
  createdAt: true,
  unsentAt: true,
  attachments: { select: ATTACHMENT_SELECT, orderBy: { id: 'asc' } },
  reactions: { select: { userId: true, reaction: true }, orderBy: { createdAt: 'asc' } },
} as const;

type MessageRow = {
  id: number;
  senderId: number;
  body: string;
  createdAt: Date;
  unsentAt: Date | null;
  attachments: Array<{ id: number; fileName: string; mimeType: string; sizeBytes: number }>;
  reactions: Array<{ userId: number; reaction: string }>;
};

/** Điều kiện "tin này người xem chưa gỡ ở phía mình" — gắn vào MỌI truy vấn đọc tin. */
function notHiddenBy(viewerId: number) {
  return { hides: { none: { userId: viewerId } } };
}

// ---------------------------------------------------------------------------
// Đọc
// ---------------------------------------------------------------------------

/** Hộp thư: mọi cuộc đã có ít nhất một tin, mới nhất lên đầu. */
export async function listConversations(viewerId: number): Promise<ChatConversationSummary[]> {
  const mine = await prisma.chatMember.findMany({
    where: { userId: viewerId },
    select: { conversationId: true, lastReadMessageId: true, clearedUpToMessageId: true },
  });
  if (mine.length === 0) return [];
  // Tin đã "xoá phía mình" không tính vào đâu cả: không làm tin cuối, không tính chưa đọc.
  const visibleAfter = (row: (typeof mine)[number]): number => row.clearedUpToMessageId ?? 0;
  const conversationIds = mine.map((row) => row.conversationId);

  /*
    Bốn truy vấn cho CẢ hộp thư, không truy vấn theo từng cuộc: người kia, id tin cuối,
    nội dung tin cuối, số chưa đọc. Không có cột "tin cuối" lưu sẵn — xem schema.prisma.
  */
  const [others, lastIds, unread] = await Promise.all([
    prisma.chatMember.findMany({
      where: { conversationId: { in: conversationIds }, userId: { not: viewerId } },
      select: { conversationId: true, userId: true, lastReadMessageId: true },
    }),
    prisma.chatMessage.groupBy({
      by: ['conversationId'],
      where: {
        ...notHiddenBy(viewerId),
        OR: mine.map((row) => ({ conversationId: row.conversationId, id: { gt: visibleAfter(row) } })),
      },
      _max: { id: true },
    }),
    prisma.chatMessage.groupBy({
      by: ['conversationId'],
      where: {
        senderId: { not: viewerId },
        ...notHiddenBy(viewerId),
        OR: mine.map((row) => ({
          conversationId: row.conversationId,
          id: { gt: Math.max(row.lastReadMessageId ?? 0, visibleAfter(row)) },
        })),
      },
      _count: { _all: true },
    }),
  ]);

  const lastMessageIds = lastIds.map((row) => row._max.id).filter((id): id is number => id !== null);
  const [lastMessages, peers] = await Promise.all([
    prisma.chatMessage.findMany({ where: { id: { in: lastMessageIds } }, select: MESSAGE_SELECT }),
    buildPeers(others.map((row) => row.userId)),
  ]);

  const otherByConversation = new Map(others.map((row) => [row.conversationId, row]));
  const lastByConversation = new Map(lastMessages.map((row) => [row.conversationId, row]));
  const unreadByConversation = new Map(unread.map((row) => [row.conversationId, row._count._all]));

  const summaries: ChatConversationSummary[] = [];
  for (const conversationId of conversationIds) {
    const other = otherByConversation.get(conversationId);
    const peer = other ? peers.get(other.userId) : undefined;
    const last = lastByConversation.get(conversationId);
    // Người kia đã bị xoá tài khoản, hoặc cuộc chưa có tin nào: không có gì để hiện.
    if (!other || !peer || !last) continue;
    summaries.push({
      peer,
      lastMessage: toMessage(last),
      unreadCount: unreadByConversation.get(conversationId) ?? 0,
      peerLastReadMessageId: other.lastReadMessageId,
    });
  }

  // Theo GIỜ tin cuối, không theo id: id chỉ tăng theo thời gian khi tin đi qua API, còn
  // dữ liệu nhập vào bằng script (seed) có thể chèn tin cũ sau tin mới.
  return summaries.sort(
    (a, b) => Date.parse(b.lastMessage?.createdAt ?? '') - Date.parse(a.lastMessage?.createdAt ?? '') || (b.lastMessage?.id ?? 0) - (a.lastMessage?.id ?? 0),
  );
}

/** Phần đầu khung chat: người kia là ai, còn gửi được không. */
export async function getThread(viewerId: number, peerId: number): Promise<ChatThreadInfo> {
  const access = await resolveAccess(viewerId, peerId);
  const peers = await buildPeers([peerId]);
  const peer = peers.get(peerId);
  if (!peer) throw new NotFoundError('Không tìm thấy cuộc trò chuyện');
  return {
    peer,
    canSend: access.canSend,
    peerLastReadMessageId: access.peerLastReadMessageId,
    background: access.background,
  };
}

/** Một trang tin, cũ → mới. `before` là id tin cũ nhất đang có ở client. */
export async function listMessages(viewerId: number, peerId: number, before?: number): Promise<ChatMessagePage> {
  const access = await resolveAccess(viewerId, peerId);
  if (access.conversationId === null) return { messages: [], hasMore: false };

  const rows = await prisma.chatMessage.findMany({
    where: {
      conversationId: access.conversationId,
      id: { gt: access.clearedUpTo, ...(before ? { lt: before } : {}) },
      ...notHiddenBy(viewerId),
    },
    orderBy: { id: 'desc' },
    take: CHAT_PAGE_SIZE + 1,
    select: MESSAGE_SELECT,
  });

  const hasMore = rows.length > CHAT_PAGE_SIZE;
  return { messages: rows.slice(0, CHAT_PAGE_SIZE).reverse().map(toMessage), hasMore };
}

/**
 * Nội dung một tệp. Chỉ hai người trong cuộc tải được; người khác nhận 404 như tệp
 * không tồn tại — trả 403 là xác nhận cho họ biết id đó có thật.
 */
export async function getAttachmentContent(
  viewerId: number,
  attachmentId: number,
): Promise<{ data: Buffer; mimeType: string; fileName: string; isImage: boolean }> {
  const file = await prisma.chatAttachment.findUnique({
    where: { id: attachmentId },
    select: {
      data: true,
      mimeType: true,
      fileName: true,
      message: {
        select: {
          id: true,
          hides: { where: { userId: viewerId }, select: { userId: true } },
          conversation: { select: { members: { where: { userId: viewerId }, select: { clearedUpToMessageId: true } } } },
        },
      },
    },
  });
  const member = file?.message.conversation.members[0];
  // Không phải thành viên, hoặc tin chứa tệp đã bị mình xoá/gỡ: như tệp không tồn tại.
  if (!file || !member || file.message.id <= (member.clearedUpToMessageId ?? 0) || file.message.hides.length > 0) {
    throw new NotFoundError('Không tìm thấy tệp');
  }
  // Prisma 6 trả Uint8Array; không bọc Buffer thì Express gửi nó thành JSON.
  return { data: Buffer.from(file.data), mimeType: file.mimeType, fileName: file.fileName, isImage: isImageMime(file.mimeType) };
}

/**
 * Ảnh HOẶC tệp đã gửi trong cuộc — một tab của mục "Ảnh và tệp" ở bảng thông tin. Mới nhất
 * trước. Lọc theo loại ngay dưới DB: lọc sau khi lấy 60 dòng chung thì cuộc nhiều ảnh sẽ có
 * tab Tệp trống dù vẫn có tệp cũ hơn.
 */
export async function listSharedFiles(
  viewerId: number,
  peerId: number,
  kind: ChatSharedFileKind,
): Promise<ChatSharedFile[]> {
  const access = await resolveAccess(viewerId, peerId);
  if (access.conversationId === null) return [];
  // Cột `mime_type` là giá trị đã qua danh sách trắng, nên "image/" đúng là ảnh — cùng luật `isImageMime`.
  const isImage = { mimeType: { startsWith: 'image/' } };
  const rows = await prisma.chatAttachment.findMany({
    where: {
      ...(kind === 'image' ? isImage : { NOT: isImage }),
      message: { conversationId: access.conversationId, id: { gt: access.clearedUpTo }, ...notHiddenBy(viewerId) },
    },
    orderBy: { id: 'desc' },
    take: SHARED_FILES_LIMIT,
    select: { ...ATTACHMENT_SELECT, message: { select: { id: true, senderId: true, createdAt: true } } },
  });
  return rows.map(({ message, ...file }) => ({
    ...file,
    isImage: isImageMime(file.mimeType),
    messageId: message.id,
    senderId: message.senderId,
    createdAt: message.createdAt.toISOString(),
  }));
}

// ---------------------------------------------------------------------------
// Ghi
// ---------------------------------------------------------------------------

/**
 * Gửi tin. Mỗi tệp thành MỘT tin riêng, chữ (nếu có) là tin cuối cùng — như Messenger: gắn
 * ba ảnh rồi bấm gửi là ba tin, mỗi tin thả cảm xúc, thu hồi, gỡ riêng được. Gộp chung một
 * tin thì muốn bỏ một ảnh phải thu hồi cả cụm.
 *
 * Tất cả nằm trong MỘT transaction: hoặc gửi đủ, hoặc không tin nào — gửi lỗi giữa chừng mà
 * để lại một nửa thì người dùng bấm "Thử lại" sẽ gửi trùng nửa đầu. Trả về các tin theo thứ tự.
 */
export async function sendMessage(viewerId: number, peerId: number, input: SendChatMessageInput): Promise<ChatMessage[]> {
  await assertCanSend(viewerId, peerId);

  if (input.attachments.length > MAX_ATTACHMENTS_PER_MESSAGE) {
    throw new BadRequestError(`Mỗi lần chỉ gửi tối đa ${MAX_ATTACHMENTS_PER_MESSAGE} tệp`);
  }
  const files = input.attachments.map((attachment) => {
    const parsed = parseAttachmentDataUrl(attachment.dataUrl, CHAT_ATTACHMENT_RULE);
    if (!parsed.ok) throw new BadRequestError(`${attachment.fileName}: ${parsed.reason}`);
    return {
      data: Buffer.from(parsed.base64, 'base64'),
      mimeType: parsed.mimeType,
      fileName: sanitizeFileName(attachment.fileName),
      sizeBytes: parsed.byteLength,
    };
  });

  const conversationId = await ensureConversation(viewerId, peerId);

  const messages = await prisma.$transaction(async (tx) => {
    const ids: number[] = [];
    /*
      Chèn TUẦN TỰ: id tăng đúng thứ tự gửi (khung chat xếp theo id), và mỗi tệp một câu
      INSERT — gộp là vượt `max_allowed_packet` 1MB của MySQL (như community.createPost).
    */
    for (const file of files) {
      const created = await tx.chatMessage.create({
        data: { conversationId, senderId: viewerId, body: '' },
        select: { id: true },
      });
      await tx.chatAttachment.create({ data: { messageId: created.id, ...file } });
      ids.push(created.id);
    }
    if (input.body) {
      const created = await tx.chatMessage.create({
        data: { conversationId, senderId: viewerId, body: input.body },
        select: { id: true },
      });
      ids.push(created.id);
    }
    // Đã trả lời thì coi như đã đọc hết tin trước đó của người kia.
    await tx.chatMember.update({
      where: { conversationId_userId: { conversationId, userId: viewerId } },
      data: { lastReadMessageId: ids[ids.length - 1] },
    });
    return tx.chatMessage.findMany({ where: { id: { in: ids } }, orderBy: { id: 'asc' }, select: MESSAGE_SELECT });
  }, { timeout: 15_000 });

  const dtos = messages.map(toMessage);
  for (const dto of dtos) {
    emitToUser(peerId, ChatEvent.MESSAGE, { peerId: viewerId, message: dto } satisfies ChatMessageEvent);
    // Cả các tab khác của chính người gửi: tin hiện ở mọi nơi họ đang mở.
    emitToUser(viewerId, ChatEvent.MESSAGE, { peerId, message: dto } satisfies ChatMessageEvent);
  }
  const last = dtos[dtos.length - 1];
  if (last) emitRead(viewerId, peerId, last.id);
  return dtos;
}

/**
 * Đánh dấu đã đọc tới `messageId`. Chỉ tiến, không lùi: hai tab gửi lệnh lệch thứ tự thì
 * tab chậm không được kéo "đã đọc" về một tin cũ hơn — điều kiện nằm ngay trong câu UPDATE.
 */
export async function markRead(viewerId: number, peerId: number, messageId: number): Promise<void> {
  const access = await resolveAccess(viewerId, peerId);
  if (access.conversationId === null) throw new NotFoundError('Không tìm thấy tin nhắn');

  const message = await prisma.chatMessage.findFirst({
    where: { id: messageId, conversationId: access.conversationId },
    select: { id: true },
  });
  if (!message) throw new NotFoundError('Không tìm thấy tin nhắn');

  const { count } = await prisma.chatMember.updateMany({
    where: {
      conversationId: access.conversationId,
      userId: viewerId,
      OR: [{ lastReadMessageId: null }, { lastReadMessageId: { lt: messageId } }],
    },
    data: { lastReadMessageId: messageId },
  });
  if (count > 0) emitRead(viewerId, peerId, messageId);
}

/**
 * Đổi nền khung chat. Nền là của CUỘC, không của riêng ai: đổi xong cả hai cùng thấy ngay.
 * Cần đang là bạn bè như khi gửi tin — hết là bạn thì cuộc chỉ còn để đọc lại.
 */
export async function setBackground(viewerId: number, peerId: number, background: ChatBackground): Promise<void> {
  await assertCanSend(viewerId, peerId);
  const conversationId = await ensureConversation(viewerId, peerId);
  await prisma.chatConversation.update({ where: { id: conversationId }, data: { background } });
  emitToUser(peerId, ChatEvent.BACKGROUND, { peerId: viewerId, background } satisfies ChatBackgroundEvent);
  emitToUser(viewerId, ChatEvent.BACKGROUND, { peerId, background } satisfies ChatBackgroundEvent);
}

/**
 * "Xoá cuộc trò chuyện" — chỉ phía mình, như Messenger. Ẩn mọi tin hiện có khỏi mắt mình
 * (kể cả tệp), người kia không mất gì. Tin mới sau đó vẫn hiện như thường, và cuộc quay
 * lại hộp thư.
 */
export async function clearConversation(viewerId: number, peerId: number): Promise<void> {
  const access = await resolveAccess(viewerId, peerId);
  if (access.conversationId === null) return;
  const last = await prisma.chatMessage.findFirst({
    where: { conversationId: access.conversationId },
    orderBy: { id: 'desc' },
    select: { id: true },
  });
  if (!last) return;
  await prisma.chatMember.update({
    where: { conversationId_userId: { conversationId: access.conversationId, userId: viewerId } },
    // Đã xoá thì cũng coi như đã đọc — không để lại số "chưa đọc" cho tin không còn thấy.
    data: { clearedUpToMessageId: last.id, lastReadMessageId: last.id },
  });
  emitToUser(viewerId, ChatEvent.CLEARED, { peerId });
  // Người kia thấy "Đã xem" như khi mình mở cuộc ra đọc.
  emitRead(viewerId, peerId, last.id);
}

// ---------------------------------------------------------------------------
// Thao tác trên một tin
// ---------------------------------------------------------------------------

/**
 * Thả (hoặc đổi) cảm xúc vào một tin; `null` là gỡ cảm xúc của mình. Cần còn là bạn bè như
 * khi gửi tin — hết là bạn thì cuộc chỉ còn để đọc lại. Trả về danh sách cảm xúc mới của tin.
 */
export async function setReaction(
  viewerId: number,
  messageId: number,
  reaction: ChatReactionKey | null,
): Promise<ChatReaction[]> {
  const target = await resolveMessage(viewerId, messageId);
  if (target.unsent) throw new BadRequestError('Tin nhắn đã bị thu hồi');
  if (!target.canSend) throw new ForbiddenError('Hai bạn không còn là bạn bè');

  if (reaction) {
    await prisma.chatMessageReaction.upsert({
      where: { messageId_userId: { messageId, userId: viewerId } },
      create: { messageId, userId: viewerId, reaction },
      update: { reaction },
    });
  } else {
    await prisma.chatMessageReaction.deleteMany({ where: { messageId, userId: viewerId } });
  }

  const rows = await prisma.chatMessageReaction.findMany({
    where: { messageId },
    orderBy: { createdAt: 'asc' },
    select: { userId: true, reaction: true },
  });
  const reactions = toReactions(rows);
  emitToUser(target.peerId, ChatEvent.REACTION, { peerId: viewerId, messageId, reactions } satisfies ChatReactionEvent);
  emitToUser(viewerId, ChatEvent.REACTION, { peerId: target.peerId, messageId, reactions } satisfies ChatReactionEvent);
  return reactions;
}

/**
 * Thu hồi tin của chính mình — mất với CẢ HAI người, như "Thu hồi với mọi người" của
 * Messenger. Không giới hạn thời gian và không cần còn là bạn bè: rút lại thứ mình đã gửi là
 * quyền của người gửi. Nội dung, tệp và cảm xúc bị xoá thật khỏi DB (thu hồi mà vẫn giữ
 * tệp dưới DB thì không phải thu hồi); dòng tin ở lại làm chỗ "… đã thu hồi một tin nhắn".
 */
export async function unsendMessage(viewerId: number, messageId: number): Promise<void> {
  const target = await resolveMessage(viewerId, messageId);
  if (target.senderId !== viewerId) throw new ForbiddenError('Chỉ thu hồi được tin nhắn của chính bạn');
  if (target.unsent) return;

  await prisma.$transaction([
    prisma.chatAttachment.deleteMany({ where: { messageId } }),
    prisma.chatMessageReaction.deleteMany({ where: { messageId } }),
    prisma.chatMessage.update({ where: { id: messageId }, data: { body: '', unsentAt: new Date() } }),
  ]);
  emitToUser(target.peerId, ChatEvent.UNSENT, { peerId: viewerId, messageId } satisfies ChatMessageRefEvent);
  emitToUser(viewerId, ChatEvent.UNSENT, { peerId: target.peerId, messageId } satisfies ChatMessageRefEvent);
}

/**
 * "Gỡ ở phía bạn": tin bất kỳ (của mình hay của người kia) biến khỏi mắt MÌNH, người kia
 * không thấy gì thay đổi. Gỡ rồi thì tin không còn thấy nữa, nên lần gỡ thứ hai nhận 404 như
 * mọi tin không thấy; `upsert` chỉ để hai request bấm cùng lúc không vấp khoá chính.
 */
export async function hideMessage(viewerId: number, messageId: number): Promise<void> {
  const target = await resolveMessage(viewerId, messageId);
  await prisma.chatMessageHide.upsert({
    where: { messageId_userId: { messageId, userId: viewerId } },
    create: { messageId, userId: viewerId },
    update: {},
  });
  emitToUser(viewerId, ChatEvent.HIDDEN, { peerId: target.peerId, messageId } satisfies ChatMessageRefEvent);
}

// ---------------------------------------------------------------------------
// Dùng chung cho socket
// ---------------------------------------------------------------------------

export async function areFriends(a: number, b: number): Promise<boolean> {
  const row = await prisma.friendship.findUnique({ where: { pairKey: friendshipPairKey(a, b) }, select: { status: true } });
  return row?.status === 'ACCEPTED';
}

export async function friendIdsOf(userId: number): Promise<number[]> {
  const rows = await prisma.friendship.findMany({
    where: { status: 'ACCEPTED', OR: [{ requesterId: userId }, { addresseeId: userId }] },
    select: { requesterId: true, addresseeId: true },
  });
  return rows.map((row) => (row.requesterId === userId ? row.addresseeId : row.requesterId));
}

// ---------------------------------------------------------------------------
// Nội bộ
// ---------------------------------------------------------------------------

interface Access {
  conversationId: number | null;
  canSend: boolean;
  peerLastReadMessageId: number | null;
  /** Tin có id <= số này đã bị mình xoá phía mình. 0 = chưa xoá gì. */
  clearedUpTo: number;
  background: ChatBackground;
}

/**
 * Quyền của `viewerId` với cuộc trò chuyện cùng `peerId` — chỗ DUY NHẤT quyết định điều này.
 *
 * Đọc được khi: đã là thành viên cuộc trò chuyện, HOẶC đang là bạn bè (cuộc chưa có tin).
 * Ngoài ra là 404 — không phân biệt "không có người này" với "không được xem".
 */
async function resolveAccess(viewerId: number, peerId: number): Promise<Access> {
  if (peerId === viewerId) throw new NotFoundError('Không tìm thấy cuộc trò chuyện');

  const [peer, conversation, friends] = await Promise.all([
    prisma.user.findUnique({ where: { id: peerId }, select: { role: true, status: true } }),
    prisma.chatConversation.findUnique({
      where: { pairKey: friendshipPairKey(viewerId, peerId) },
      select: {
        id: true,
        background: true,
        members: { select: { userId: true, lastReadMessageId: true, clearedUpToMessageId: true } },
      },
    }),
    areFriends(viewerId, peerId),
  ]);
  if (!peer || peer.role !== UserRole.USER) throw new NotFoundError('Không tìm thấy cuộc trò chuyện');

  const me = conversation?.members.find((member) => member.userId === viewerId);
  if (!me && !friends) throw new NotFoundError('Không tìm thấy cuộc trò chuyện');

  return {
    conversationId: me && conversation ? conversation.id : null,
    canSend: friends && peer.status === UserStatus.ACTIVE,
    peerLastReadMessageId: conversation?.members.find((member) => member.userId === peerId)?.lastReadMessageId ?? null,
    clearedUpTo: me?.clearedUpToMessageId ?? 0,
    // Cột là chuỗi tự do dưới DB; khoá lạ (nền đã gỡ khỏi danh mục) thì về mặc định.
    background: conversation && isChatBackground(conversation.background) ? conversation.background : DEFAULT_CHAT_BACKGROUND,
  };
}

/**
 * Một tin mà người xem đang THẤY: là thành viên cuộc, tin nằm sau mốc "xoá cuộc trò chuyện"
 * và chưa bị gỡ ở phía mình. Ngoài ra 404. Quyền đọc/gửi vẫn đi qua `resolveAccess`.
 */
async function resolveMessage(
  viewerId: number,
  messageId: number,
): Promise<{ senderId: number; unsent: boolean; peerId: number; canSend: boolean }> {
  const message = await prisma.chatMessage.findUnique({
    where: { id: messageId },
    select: {
      senderId: true,
      unsentAt: true,
      hides: { where: { userId: viewerId }, select: { userId: true } },
      conversation: { select: { members: { select: { userId: true } } } },
    },
  });
  const members = message?.conversation.members.map((member) => member.userId) ?? [];
  const peerId = members.find((userId) => userId !== viewerId);
  if (!message || !members.includes(viewerId) || peerId === undefined || message.hides.length > 0) {
    throw new NotFoundError('Không tìm thấy tin nhắn');
  }
  const access = await resolveAccess(viewerId, peerId);
  if (messageId <= access.clearedUpTo) throw new NotFoundError('Không tìm thấy tin nhắn');
  return { senderId: message.senderId, unsent: message.unsentAt !== null, peerId, canSend: access.canSend };
}

async function assertCanSend(viewerId: number, peerId: number): Promise<void> {
  if (peerId === viewerId) throw new BadRequestError('Không thể nhắn tin cho chính mình');
  const peer = await prisma.user.findUnique({ where: { id: peerId }, select: { role: true, status: true } });
  if (!peer || peer.role !== UserRole.USER) throw new NotFoundError('Không tìm thấy người dùng');
  if (!(await areFriends(viewerId, peerId))) {
    throw new ForbiddenError('Chỉ nhắn tin được với người đã kết bạn');
  }
  if (peer.status !== UserStatus.ACTIVE) throw new ForbiddenError('Tài khoản này hiện không nhận tin nhắn');
}

/**
 * Lấy cuộc trò chuyện của cặp, tạo nếu chưa có.
 *
 * Hai người nhắn cho nhau lần đầu cùng lúc thì cả hai cùng thấy "chưa có" và cùng tạo —
 * unique `pair_key` chặn bản thứ hai (P2002), bên thua đọc lại bản bên thắng đã tạo.
 */
async function ensureConversation(a: number, b: number): Promise<number> {
  const pairKey = friendshipPairKey(a, b);
  const existing = await prisma.chatConversation.findUnique({ where: { pairKey }, select: { id: true } });
  if (existing) return existing.id;
  try {
    const created = await prisma.chatConversation.create({
      data: { pairKey, members: { create: [{ userId: a }, { userId: b }] } },
      select: { id: true },
    });
    return created.id;
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
      const winner = await prisma.chatConversation.findUniqueOrThrow({ where: { pairKey }, select: { id: true } });
      return winner.id;
    }
    throw error;
  }
}

function emitRead(readerId: number, peerId: number, messageId: number): void {
  // Người kia: vẽ "Đã xem". Các tab của chính người đọc: xoá số chưa đọc ở mọi nơi.
  emitToUser(peerId, ChatEvent.READ, { peerId: readerId, readerId, messageId } satisfies ChatReadEvent);
  emitToUser(readerId, ChatEvent.READ, { peerId, readerId, messageId } satisfies ChatReadEvent);
}

async function buildPeers(userIds: number[]): Promise<Map<number, ChatPeer>> {
  if (userIds.length === 0) return new Map();
  const [users, frames] = await Promise.all([
    prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, publicId: true, name: true, lastLoginAt: true, avatar: true },
    }),
    getEquippedFrameUrls(userIds),
  ]);
  return new Map(
    users.map((user) => [
      user.id,
      {
        userId: user.id,
        publicId: user.publicId ?? '',
        name: user.name,
        avatarDataUrl: avatarToDataUrl(user.avatar),
        avatarFrameUrl: frames.get(user.id) ?? null,
        online: isOnline(user.id),
        lastActiveAt: user.lastLoginAt?.toISOString() ?? null,
      },
    ]),
  );
}

function toMessage(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    senderId: row.senderId,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    attachments: row.attachments.map(
      (file): ChatAttachmentInfo => ({ ...file, isImage: isImageMime(file.mimeType) }),
    ),
    unsent: row.unsentAt !== null,
    reactions: toReactions(row.reactions),
  };
}

/** Cột là chuỗi tự do dưới DB; khoá lạ (cảm xúc đã gỡ khỏi danh mục) thì bỏ qua. */
function toReactions(rows: Array<{ userId: number; reaction: string }>): ChatReaction[] {
  return rows.flatMap((row) => (isChatReaction(row.reaction) ? [{ userId: row.userId, reaction: row.reaction }] : []));
}

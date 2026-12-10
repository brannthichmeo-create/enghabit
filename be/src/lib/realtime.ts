import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { UserStatus } from '@enghabit/shared';
import { env } from '../config/env.js';
import { verifyAccessToken, type AccessTokenPayload } from '../modules/auth/token.service.js';
import { logger } from './logger.js';
import { prisma } from './prisma.js';

/**
 * Kênh đẩy thời gian thực (Socket.IO) — dùng chung cho mọi module, hiện chỉ có `chat`.
 *
 * Ba quy tắc:
 *
 * 1. **Socket chỉ để ĐẨY, không để GHI.** Gửi tin vẫn đi qua REST (`POST /chat/...`) để
 *    dùng lại nguyên lớp kiểm tra sẵn có: token, cờ tính năng, Zod, trần dung lượng. Ghi
 *    DB xong service mới gọi `emitToUser`. Duy nhất "đang soạn tin" đi thẳng qua socket,
 *    vì nó không ghi gì cả.
 * 2. **Mỗi người một phòng `user:<id>`.** Một người mở ba tab là ba socket cùng phòng, nên
 *    đẩy một lần là cả ba tab nhận — không phải tự giữ danh sách socket.
 * 3. **Trạng thái trực tuyến nằm trong bộ nhớ của tiến trình.** Đúng với một máy chủ
 *    (cách chạy hiện tại). Chạy nhiều bản thì phải gắn Redis adapter, nếu không người ở máy A
 *    không thấy tin đẩy từ máy B.
 */

let io: Server | null = null;

/** Số socket đang mở của từng người — 0 là rời mạng. */
const connections = new Map<number, number>();

type PresenceListener = (userId: number, online: boolean) => void;
const presenceListeners: PresenceListener[] = [];
type SocketSetup = (socket: Socket, user: AccessTokenPayload) => void;
const socketSetups: SocketSetup[] = [];

export function roomOf(userId: number): string {
  return `user:${userId}`;
}

export function attachRealtime(server: HttpServer): Server {
  io = new Server(server, {
    cors: { origin: env.CORS_ORIGIN.split(','), credentials: true },
    // Tin có tệp đi qua REST, socket chỉ chở sự kiện nhỏ — không cần trần 1MB mặc định.
    maxHttpBufferSize: 16 * 1024,
  });

  /*
    Xác thực lúc bắt tay bằng đúng access token của REST, gửi trong `auth` chứ không trên
    query string (query string nằm lại trong log của proxy).

    Kiểm thêm trạng thái tài khoản dưới DB: access token còn hạn 15 phút sau khi bị khoá,
    mà socket thì sống lâu hơn thế nhiều. Socket đang mở lúc bị khoá do
    `disconnectUser` cắt (gọi từ admin.service).
  */
  io.use((socket, next) => {
    void (async () => {
      const token: unknown = socket.handshake.auth?.token;
      if (typeof token !== 'string' || token === '') return next(new Error('UNAUTHORIZED'));
      let payload: AccessTokenPayload;
      try {
        payload = verifyAccessToken(token);
      } catch {
        return next(new Error('UNAUTHORIZED'));
      }
      const user = await prisma.user.findUnique({ where: { id: payload.sub }, select: { status: true } });
      if (!user || user.status !== UserStatus.ACTIVE) return next(new Error('UNAUTHORIZED'));
      socket.data.user = payload;
      next();
    })().catch((error: unknown) => {
      logger.warn({ err: (error as Error).message }, '[realtime] Lỗi xác thực socket');
      next(new Error('UNAVAILABLE'));
    });
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as AccessTokenPayload;
    void socket.join(roomOf(user.sub));

    const before = connections.get(user.sub) ?? 0;
    connections.set(user.sub, before + 1);
    if (before === 0) notifyPresence(user.sub, true);

    for (const setup of socketSetups) setup(socket, user);

    socket.on('disconnect', () => {
      const left = (connections.get(user.sub) ?? 1) - 1;
      if (left <= 0) {
        connections.delete(user.sub);
        notifyPresence(user.sub, false);
      } else {
        connections.set(user.sub, left);
      }
    });
  });

  return io;
}

/** Đẩy một sự kiện tới mọi tab đang mở của một người. Chưa khởi tạo (test, script) thì bỏ qua. */
export function emitToUser(userId: number, event: string, payload: unknown): void {
  io?.to(roomOf(userId)).emit(event, payload);
}

export function isOnline(userId: number): boolean {
  return (connections.get(userId) ?? 0) > 0;
}

/** Cắt mọi socket của một người — gọi khi tài khoản bị khoá hoặc bị xoá. */
export function disconnectUser(userId: number): void {
  io?.in(roomOf(userId)).disconnectSockets(true);
}

/** Module đăng ký xử lý sự kiện client gửi lên (vd "đang soạn tin" của chat). */
export function onSocketConnected(setup: SocketSetup): void {
  socketSetups.push(setup);
}

/** Module đăng ký nghe lúc một người trực tuyến (socket đầu tiên) hoặc rời mạng (socket cuối). */
export function onPresenceChange(listener: PresenceListener): void {
  presenceListeners.push(listener);
}

function notifyPresence(userId: number, online: boolean): void {
  for (const listener of presenceListeners) {
    try {
      listener(userId, online);
    } catch (error) {
      logger.warn({ err: (error as Error).message }, '[realtime] Lỗi khi báo trạng thái trực tuyến');
    }
  }
}

import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '../../features/auth/auth.store';
import { REALTIME_URL } from './config';

/**
 * Một kết nối Socket.IO duy nhất cho cả tab (backend: be/src/lib/realtime.ts).
 *
 * Token gửi bằng HÀM `auth`, không phải giá trị: Socket.IO gọi lại hàm này mỗi lần nối
 * lại, nên lần nối sau dùng token mới nhất trong store chứ không phải token đã hết hạn
 * từ lúc mở trang.
 *
 * Máy chủ từ chối lúc bắt tay (token hết hạn) thì Socket.IO KHÔNG tự thử lại — phải tự
 * refresh rồi nối lại. Giới hạn số lần để token bị từ chối vì lý do khác (tài khoản bị
 * khoá) không thành vòng lặp vô tận.
 */

let socket: Socket | null = null;
let authRetries = 0;
const MAX_AUTH_RETRIES = 2;

export function connectRealtime(): Socket {
  if (socket) return socket;

  const created = io(REALTIME_URL, {
    auth: (cb) => cb({ token: useAuthStore.getState().accessToken ?? '' }),
    withCredentials: true,
  });

  created.on('connect', () => {
    authRetries = 0;
  });

  created.on('connect_error', (error) => {
    if (error.message !== 'UNAUTHORIZED' || authRetries >= MAX_AUTH_RETRIES) return;
    authRetries += 1;
    void useAuthStore
      .getState()
      .refresh()
      .then((token) => {
        if (token && socket === created) created.connect();
      });
  });

  socket = created;
  return created;
}

export function disconnectRealtime(): void {
  socket?.disconnect();
  socket = null;
  authRetries = 0;
}

/** Socket đang mở, hoặc null nếu chưa kết nối (vd tính năng tắt, quản trị viên). */
export function currentSocket(): Socket | null {
  return socket;
}

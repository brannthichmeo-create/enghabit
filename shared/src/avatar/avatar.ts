/**
 * Ảnh đại diện: giới hạn và cách kiểm tra chuỗi data URL.
 *
 * Dùng chung vì cả hai phía đều cần cùng một luật: FE báo lỗi ngay khi người dùng chọn
 * file để không phải chờ upload, BE kiểm lại lần nữa vì FE có thể bị bỏ qua hoàn toàn
 * (gọi thẳng API). Chỉ định nghĩa một lần ở đây để hai bên không bao giờ lệch ngưỡng.
 *
 * Ảnh được thu nhỏ ở phía client trước khi gửi (canvas), nên ngưỡng dưới đây là cho
 * ảnh ĐÃ thu nhỏ, không phải file gốc người dùng chọn.
 */

import { base64ByteLength } from '../encoding/base64.js';

/** Cạnh của ảnh sau khi thu nhỏ. Avatar hiển thị lớn nhất là 64px nên 256 là dư cho màn hình retina. */
export const AVATAR_DIMENSION = 256;

/**
 * Giới hạn dữ liệu ảnh sau khi giải mã base64.
 *
 * 200KB là rất rộng cho một ảnh 256×256 (thường chỉ 20-40KB) nhưng vẫn đủ nhỏ để nhét
 * thẳng vào phản hồi `/auth/me` mà không làm chậm lần tải đầu.
 */
export const AVATAR_MAX_BYTES = 200_000;

/**
 * Định dạng chấp nhận. Không nhận SVG: SVG là tài liệu chạy được script, cho phép tải
 * lên rồi hiển thị lại cho người khác là mở đường cho XSS.
 */
export const ALLOWED_AVATAR_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AvatarMimeType = (typeof ALLOWED_AVATAR_MIME)[number];

export type ParsedAvatar =
  | { ok: true; mimeType: AvatarMimeType; base64: string; byteLength: number }
  | { ok: false; reason: string };

const DATA_URL_PATTERN = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/;

/**
 * Tách và kiểm tra một data URL ảnh.
 *
 * Trả về lý do bằng tiếng Việt để hiển thị thẳng cho người dùng, thay vì ném lỗi —
 * đây là dữ liệu người dùng nhập, sai là chuyện bình thường chứ không phải sự cố.
 *
 * `maxBytes` mặc định là ngưỡng ảnh đại diện; ảnh bìa trang cá nhân truyền ngưỡng riêng
 * (`parseProfileCoverDataUrl`) — cùng một luật định dạng, chỉ khác dung lượng.
 */
export function parseImageDataUrl(dataUrl: string, maxBytes: number = AVATAR_MAX_BYTES): ParsedAvatar {
  const match = DATA_URL_PATTERN.exec(dataUrl.trim());
  if (!match) return { ok: false, reason: 'Ảnh không đúng định dạng' };

  const [, mimeType, base64] = match as unknown as [string, string, string];

  if (!ALLOWED_AVATAR_MIME.includes(mimeType as AvatarMimeType)) {
    return { ok: false, reason: 'Chỉ nhận ảnh JPG, PNG hoặc WebP' };
  }

  const byteLength = base64ByteLength(base64);
  if (byteLength === 0) return { ok: false, reason: 'Ảnh rỗng' };
  if (byteLength > maxBytes) {
    return { ok: false, reason: `Ảnh quá lớn (tối đa ${Math.round(maxBytes / 1000)}KB)` };
  }

  return { ok: true, mimeType: mimeType as AvatarMimeType, base64, byteLength };
}

// --- Ảnh bìa trang cá nhân ---
//
// Băng ảnh ngang ở đầu trang cá nhân (kiểu Zalo), avatar tròn đè lên mép dưới. Ảnh được
// CẮT SẴN ở client theo đúng tỉ lệ khung rồi mới gửi — khác ảnh bìa bộ thẻ (lưu ảnh gốc
// + hai vùng cắt) vì ảnh bìa hồ sơ chỉ hiện ở MỘT dạng khung, muốn chỉnh thì chọn lại ảnh.

/** Tỉ lệ khung ảnh bìa (rộng / cao). FE vẽ khung và khung cắt theo đúng số này. */
export const PROFILE_COVER_ASPECT = 3;

/** Bề rộng ảnh sau khi cắt — thẻ hồ sơ rộng nhất cỡ 1100px, 1500 đủ cho màn retina vừa. */
export const PROFILE_COVER_WIDTH = 1500;

/** Ảnh bìa không nhúng vào `/auth/me` (khác avatar) nên được rộng hơn ngưỡng 200KB. */
export const PROFILE_COVER_MAX_BYTES = 500_000;

/** Kiểm tra ảnh bìa — FE gọi trước khi gửi để báo lỗi ngay, BE gọi lại vì API gọi thẳng được. */
export function parseProfileCoverDataUrl(dataUrl: string): ParsedAvatar {
  return parseImageDataUrl(dataUrl, PROFILE_COVER_MAX_BYTES);
}

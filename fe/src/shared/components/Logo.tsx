import { Wordmark } from './Wordmark';

/**
 * Logo ENG//HABIT — mèo xanh + tên hệ thống.
 *
 * Định nghĩa một chỗ để mọi nơi dùng cùng một kích thước, khoảng cách và chữ,
 * tránh mỗi trang tự dựng lại rồi lệch nhau.
 */

/** `fill`: mèo lấp đầy khung cha (khung cha đặt kích thước) — dùng cho ảnh bìa mặc định. */
type LogoSize = 'sm' | 'md' | 'lg' | 'fill';

const MARK_SIZES: Record<LogoSize, string> = {
  sm: 'h-8 w-8',
  md: 'h-11 w-11',
  lg: 'h-16 w-16',
  fill: 'h-full w-full',
};

/**
 * Mọi cỡ dùng chung một ảnh: mèo xanh nền trong suốt (`logo.png`). Hình khối đặc nên đọc
 * được ở 32px; favicon (`icon-*.png`) xuất từ cùng hình đó.
 */
const MARK_SRC = '/logo.png';

export function Logo({
  size = 'md',
  withText = true,
  onLight = false,
}: {
  size?: LogoSize;
  withText?: boolean;
  /**
   * Đặt trên nền LUÔN sáng ở cả hai chế độ (panel đăng nhập) — buộc dùng bản navy.
   *
   * Bỏ trống là để tên hệ thống tự đổi bản theo chế độ giao diện, đúng cho khung app:
   * nền hệ thống pastel giờ sáng ở chế độ sáng và tối ở chế độ tối.
   */
  onLight?: boolean;
}): JSX.Element {
  return (
    <span className={size === 'fill' ? 'flex h-full w-full' : 'inline-flex items-center gap-2'}>
      <img
        src={MARK_SRC}
        alt=""
        aria-hidden
        className={`${MARK_SIZES[size]} shrink-0 object-contain`}
        // Logo hiện ở màn hình đầu tiên nên tải sớm, không lazy
        loading="eager"
        decoding="async"
      />
      {withText && size !== 'fill' && <Wordmark size={size} on={onLight ? 'light' : 'auto'} />}
    </span>
  );
}

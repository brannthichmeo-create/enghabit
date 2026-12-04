import type { CSSProperties, ReactNode } from 'react';
import { ChibiMascot, type MascotMood } from './ChibiMascot';

/**
 * Khoảnh khắc thành tích: linh vật ăn mừng + một đợt hoa giấy rơi, rồi thôi.
 *
 * Hoa giấy chạy MỘT lần lúc khối hiện ra, không lặp — lặp lại là biến lời chúc mừng
 * thành thứ gây xao nhãng ngay trên màn hình người học đang đọc kết quả. Người bật
 * giảm chuyển động thì không có hoa giấy (index.css), chỉ còn linh vật đứng yên.
 *
 * Màu hoa giấy là token trang trí của theme (brand, blush, sky, mint, accent), nên đổi
 * theme là hoa giấy đổi màu theo.
 */

const COLORS = ['--brand', '--blush', '--sky', '--mint', '--accent'] as const;

/**
 * Vị trí cố định chứ không ngẫu nhiên mỗi lần vẽ: ngẫu nhiên trong lúc render làm hai
 * lần render (StrictMode) ra hai đợt khác nhau, và không kiểm thử lại được.
 */
const PIECES = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i % 7) * 70,
  drift: ((i * 53) % 60) - 30,
  spin: 240 + ((i * 97) % 360),
  color: COLORS[i % COLORS.length] as string,
  round: i % 3 === 0,
}));

export function Celebration({
  mood = 'celebrating',
  title,
  children,
}: {
  mood?: MascotMood;
  title: string;
  /** Dòng phụ, số liệu, nút… nằm dưới tiêu đề. */
  children?: ReactNode;
}): JSX.Element {
  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-x-0 -top-5 h-56 overflow-hidden" aria-hidden>
        {PIECES.map((piece, i) => (
          <span
            key={i}
            className="confetti-piece"
            style={
              {
                left: `${piece.left}%`,
                animationDelay: `${piece.delay}ms`,
                backgroundColor: `rgb(var(${piece.color}))`,
                borderRadius: piece.round ? '999px' : undefined,
                '--drift': `${piece.drift}px`,
                '--spin': `${piece.spin}deg`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <ChibiMascot mood={mood} size="lg" className="mx-auto" />
      <p className="mt-2 text-xl font-bold text-content">{title}</p>
      {children}
    </div>
  );
}

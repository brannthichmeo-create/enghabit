import type { CSSProperties } from 'react';

/**
 * Lớp cảnh nền động của khung app: bụi sáng lơ lửng, đèn treo đung đưa và tách cà phê
 * bốc khói.
 *
 * Component KHÔNG biết theme nào đang dùng. Nó luôn được vẽ, còn hiện hay ẩn là việc của
 * CSS (`.ambient-scene` trong index.css): chỉ skin `cafe` bật nó lên. Thêm cảnh cho theme
 * khác thì thêm luật CSS, không thêm nhánh `if (theme === …)` ở đây.
 *
 * Ba ràng buộc giữ cho lớp này vô hại:
 *   - `position: fixed` + `z-index: -1` ở gốc stacking context: nằm dưới mọi nội dung,
 *     thẻ có nền nên tự che nó, chỉ lộ ra ở khoảng trống của nền hệ thống;
 *   - là anh em của nội dung, không bao giờ là tổ tiên — transform của hiệu ứng không
 *     thể nhốt hộp thoại nào;
 *   - `aria-hidden` và `pointer-events: none`: thuần trang trí, không nhận chuột, trình
 *     đọc màn hình bỏ qua. Bản giảm chuyển động dừng hết, xem cuối index.css.
 */

/**
 * Vị trí cố định thay vì `Math.random()`: mỗi lần render lại ra cùng một cảnh, không
 * nhảy lung tung khi chuyển trang. Độ trễ âm để vừa mở app đã thấy bụi đang bay giữa
 * chừng chứ không phải chờ chúng bò lên từ đáy.
 */
const MOTES: readonly { x: number; size: number; duration: number; delay: number; drift: number }[] = [
  { x: 6, size: 3, duration: 26, delay: -4, drift: 30 },
  { x: 14, size: 2, duration: 32, delay: -18, drift: -20 },
  { x: 23, size: 4, duration: 29, delay: -9, drift: 40 },
  { x: 31, size: 2, duration: 35, delay: -27, drift: 15 },
  { x: 40, size: 3, duration: 24, delay: -14, drift: -35 },
  { x: 48, size: 2, duration: 38, delay: -3, drift: 25 },
  { x: 57, size: 3, duration: 30, delay: -21, drift: -15 },
  { x: 64, size: 5, duration: 34, delay: -11, drift: 45 },
  { x: 71, size: 2, duration: 27, delay: -25, drift: -30 },
  { x: 78, size: 3, duration: 31, delay: -7, drift: 20 },
  { x: 84, size: 4, duration: 25, delay: -16, drift: -25 },
  { x: 90, size: 2, duration: 36, delay: -30, drift: 35 },
  { x: 95, size: 3, duration: 28, delay: -12, drift: -10 },
  { x: 52, size: 2, duration: 40, delay: -34, drift: 10 },
];

export function AmbientScene(): JSX.Element {
  return (
    <div className="ambient-scene" aria-hidden>
      <div className="ambient-motes">
        {MOTES.map((mote, index) => (
          <span
            key={index}
            style={
              {
                left: `${mote.x}%`,
                width: mote.size,
                height: mote.size,
                animationDuration: `${mote.duration}s`,
                animationDelay: `${mote.delay}s`,
                '--drift': `${mote.drift}px`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <PendantLamp className="ambient-lamp ambient-lamp-1" />
      <PendantLamp className="ambient-lamp ambient-lamp-2" />

      <CoffeeCup />
    </div>
  );
}

/** Đèn treo chao đồng thau: dây, chao, bóng đèn và quầng sáng hắt xuống. */
function PendantLamp({ className }: { className: string }): JSX.Element {
  return (
    <svg className={className} viewBox="0 0 80 260" fill="none">
      <line x1="40" y1="0" x2="40" y2="150" className="lamp-cord" strokeWidth="1.5" />
      <ellipse cx="40" cy="228" rx="38" ry="26" className="lamp-glow" />
      <path d="M33 150h14l2 6H31z" className="lamp-cap" />
      <path d="M31 156c-12 4-19 14-21 26h60c-2-12-9-22-21-26z" className="lamp-shade" />
      <path d="M14 178c4-8 10-14 18-17" className="lamp-shine" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="40" cy="184" rx="9" ry="5" className="lamp-bulb" />
    </svg>
  );
}

/** Tách cà phê trên đĩa, mặt cà phê có hình trái tim latte, ba làn khói bay lên. */
function CoffeeCup(): JSX.Element {
  return (
    <svg className="ambient-cup" viewBox="0 0 100 130" fill="none">
      <g className="cup-steam" strokeWidth="3" strokeLinecap="round">
        <path d="M38 58c-6-8 6-14 0-22s6-14 0-22" />
        <path d="M50 60c-6-8 6-14 0-22s6-14 0-22" />
        <path d="M62 58c-6-8 6-14 0-22s6-14 0-22" />
      </g>
      <ellipse cx="50" cy="118" rx="44" ry="8" className="cup-saucer" />
      <path d="M78 82h5a10 10 0 0 1 0 20h-7" className="cup-handle" strokeWidth="5" strokeLinecap="round" />
      <path d="M20 74h60v14a30 26 0 0 1-60 0z" className="cup-body" />
      <ellipse cx="50" cy="74" rx="30" ry="6" className="cup-coffee" />
      <path d="M50 78c-6-3-7-6-4-7 2 0 3 1 4 2 1-1 2-2 4-2 3 1 2 4-4 7z" className="cup-latte" />
    </svg>
  );
}

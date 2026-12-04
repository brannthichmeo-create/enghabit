import type { ReactNode } from 'react';

/**
 * Linh vật thương hiệu ở dạng chibi — bản tròn trịa, mắt to của nhân vật xanh ngọc cầm
 * loa vàng trong logo, thêm mầm lá trên đầu (thói quen là thứ lớn dần lên).
 *
 * KHÁC với linh vật mua ở Cửa hàng (`features/shop/EquippedMascot`): đó là vật phẩm của
 * người học, còn đây là nhân vật của chính ứng dụng — xuất hiện ở lời chào, trạng thái
 * rỗng, lúc tải và lúc hoàn thành bài học.
 *
 * Vẽ bằng SVG thuần nên:
 *  - nét và màu là token (`--mascot-*` trong index.css), không phải ảnh phải xuất lại;
 *  - mỗi biểu cảm chỉ khác nhau ở mắt, miệng, tay và đạo cụ — cùng một thân, nên các
 *    trạng thái luôn nhất quán với nhau;
 *  - chuyển động (lơ lửng, chớp mắt, vẫy tay…) là CSS, tự tắt khi người dùng bật giảm
 *    chuyển động.
 *
 * Muốn thay bằng bộ ảnh vẽ tay chính thức: giữ nguyên props (`mood`, `size`) và thay
 * phần ruột `<svg>` bằng `<img src={…[mood]}>` — mọi chỗ đang dùng không phải sửa.
 */

export type MascotMood =
  | 'welcome'
  | 'happy'
  | 'learning'
  | 'thinking'
  | 'encouraging'
  | 'celebrating'
  | 'sleeping';

export type MascotSize = '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';

/** Tên hiển thị của từng biểu cảm — câu gốc tiếng Việt, dịch ở chỗ hiển thị. */
export const MASCOT_MOOD_LABELS: Record<MascotMood, string> = {
  welcome: 'Chào mừng',
  happy: 'Vui vẻ',
  learning: 'Đang học',
  thinking: 'Suy nghĩ',
  encouraging: 'Cổ vũ',
  celebrating: 'Ăn mừng',
  sleeping: 'Ngủ',
};

const SIZES: Record<MascotSize, string> = {
  // Chỉ cho ảnh thu nhỏ của theme — dưới cỡ này nét mặt không còn đọc được
  '2xs': 'h-7 w-7',
  xs: 'h-10 w-10',
  sm: 'h-16 w-16',
  md: 'h-24 w-24',
  lg: 'h-36 w-36',
  xl: 'h-48 w-48',
};

const LINE = 'rgb(var(--mascot-line))';
const BODY = 'rgb(var(--mascot-body))';
const SHADE = 'rgb(var(--mascot-shade))';
const CHEEK = 'rgb(var(--mascot-cheek))';
const ACCENT = 'rgb(var(--mascot-accent))';
const LEAF = 'rgb(var(--mint))';

const STROKE = { stroke: LINE, strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;

export function ChibiMascot({
  mood = 'happy',
  size = 'md',
  label,
  className = '',
}: {
  mood?: MascotMood;
  size?: MascotSize;
  /**
   * Tên cho trình đọc màn hình. Bỏ trống thì linh vật là hình trang trí (`aria-hidden`)
   * — gần như mọi chỗ đều vậy, vì chữ bên cạnh đã nói đủ ý.
   */
  label?: string;
  className?: string;
}): JSX.Element {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };

  return (
    <svg
      viewBox="0 0 120 120"
      className={`chibi-mascot shrink-0 ${SIZES[size]} ${className}`}
      {...a11y}
    >
      <g className={mood === 'celebrating' ? 'm-bounce' : 'm-float'}>
        <Behind mood={mood} />

        {/* Chân */}
        <path d="M50 98 L49 108" {...STROKE} />
        <path d="M70 98 L71 108" {...STROKE} />
        <path d="M44 109 H54 M66 109 H76" {...STROKE} />

        {/* Mầm lá trên đầu */}
        <path d="M60 23 Q59 16 61 11" {...STROKE} />
        <path d="M61 13 Q68 5 75 9 Q69 16 61 13 Z" fill={LEAF} stroke={LINE} strokeWidth={2} strokeLinejoin="round" />
        <path d="M60 15 Q53 8 47 12 Q53 18 60 15 Z" fill={LEAF} stroke={LINE} strokeWidth={2} strokeLinejoin="round" />

        {/* Thân — khối tròn hơi méo như nét vẽ tay của logo */}
        <path
          d="M58 22 C82 20 99 34 98 58 C97 84 83 99 60 99 C36 99 21 85 22 60 C23 36 36 23 58 22 Z"
          fill={BODY}
          stroke={LINE}
          strokeWidth={2.6}
        />
        {/* Mảng tối phía dưới và đốm sáng phía trên tạo khối, không dùng gradient */}
        <path d="M30 76 C38 92 52 97 62 97 C78 97 90 88 95 72 C86 86 70 91 56 89 C44 87 35 83 30 76 Z" fill={SHADE} opacity={0.55} />
        <ellipse cx={42} cy={36} rx={9} ry={5} fill="white" opacity={0.45} transform="rotate(-25 42 36)" />

        {/* Má hồng */}
        <ellipse cx={39} cy={68} rx={5.5} ry={3.2} fill={CHEEK} opacity={0.85} />
        <ellipse cx={81} cy={68} rx={5.5} ry={3.2} fill={CHEEK} opacity={0.85} />

        <Eyes mood={mood} />
        <Mouth mood={mood} />
        <Front mood={mood} />
      </g>
    </svg>
  );
}

/** Mắt mở thường: tròng đen to kèm đốm sáng — phần "chibi" nhất của gương mặt. */
function OpenEye({ cx, cy, dx = 0, dy = 0 }: { cx: number; cy: number; dx?: number; dy?: number }): JSX.Element {
  return (
    <>
      <ellipse cx={cx + dx} cy={cy + dy} rx={5.2} ry={6.6} fill={LINE} />
      <circle cx={cx + dx - 1.7} cy={cy + dy - 2.4} r={1.9} fill="white" />
      <circle cx={cx + dx + 1.6} cy={cy + dy + 2} r={0.9} fill="white" />
    </>
  );
}

function Eyes({ mood }: { mood: MascotMood }): JSX.Element {
  switch (mood) {
    case 'happy':
    case 'celebrating':
      // Mắt cười ^ ^
      return (
        <g>
          <path d="M41 60 Q46 52 51 60" {...STROKE} strokeWidth={3} />
          <path d="M69 60 Q74 52 79 60" {...STROKE} strokeWidth={3} />
        </g>
      );
    case 'sleeping':
      // Mắt nhắm cong xuống
      return (
        <g>
          <path d="M41 58 Q46 63 51 58" {...STROKE} strokeWidth={3} />
          <path d="M69 58 Q74 63 79 58" {...STROKE} strokeWidth={3} />
        </g>
      );
    case 'encouraging':
      // Nháy một mắt
      return (
        <g>
          <g className="m-eyes">
            <OpenEye cx={46} cy={58} />
          </g>
          <path d="M69 59 Q74 52 79 59" {...STROKE} strokeWidth={3} />
        </g>
      );
    case 'thinking':
      // Liếc lên phía bóng nghĩ
      return (
        <g className="m-eyes">
          <OpenEye cx={46} cy={58} dx={2} dy={-2} />
          <OpenEye cx={74} cy={58} dx={2} dy={-2} />
        </g>
      );
    case 'learning':
      // Nhìn xuống cuốn sách
      return (
        <g className="m-eyes">
          <OpenEye cx={46} cy={58} dy={2} />
          <OpenEye cx={74} cy={58} dy={2} />
        </g>
      );
    default:
      return (
        <g className="m-eyes">
          <OpenEye cx={46} cy={58} />
          <OpenEye cx={74} cy={58} />
        </g>
      );
  }
}

function Mouth({ mood }: { mood: MascotMood }): JSX.Element {
  switch (mood) {
    case 'welcome':
    case 'celebrating':
      // Miệng mở cười, có lưỡi
      return (
        <g>
          <path d="M52 70 Q60 82 68 70 Z" fill={LINE} stroke={LINE} strokeWidth={2} strokeLinejoin="round" />
          <path d="M56 75.5 Q60 73 64 75.5 Q60 79 56 75.5 Z" fill={CHEEK} />
        </g>
      );
    case 'thinking':
      return <ellipse cx={63} cy={73} rx={2.6} ry={2.2} fill={LINE} />;
    case 'sleeping':
      return <path d="M57 73 Q60 75.5 63 73" {...STROKE} strokeWidth={2.2} />;
    case 'learning':
      return <path d="M55 72 Q60 75 65 72" {...STROKE} strokeWidth={2.4} />;
    default:
      return <path d="M53 70 Q60 78 67 70" {...STROKE} />;
  }
}

/** Thứ nằm SAU thân: cánh tay giơ cao, loa, bóng nghĩ. */
function Behind({ mood }: { mood: MascotMood }): ReactNode {
  switch (mood) {
    case 'encouraging':
      // Loa vàng của logo, cầm bên trái
      return (
        <g>
          <path d="M28 54 L6 40 L6 74 L28 62 Z" fill={ACCENT} stroke={LINE} strokeWidth={2.4} strokeLinejoin="round" />
          <path d="M6 40 Q1 57 6 74" {...STROKE} strokeWidth={2.2} />
          <path d="M12 46 Q9 57 12 68" {...STROKE} strokeWidth={1.8} />
        </g>
      );
    case 'thinking':
      return (
        <g className="m-dots" fill="white" stroke={LINE} strokeWidth={2}>
          <circle cx={99} cy={34} r={3} />
          <circle cx={106} cy={24} r={4.2} />
          <ellipse cx={108} cy={10} rx={9} ry={6.5} />
        </g>
      );
    default:
      return null;
  }
}

/** Tay và đạo cụ nằm TRƯỚC thân. */
function Front({ mood }: { mood: MascotMood }): JSX.Element {
  switch (mood) {
    case 'welcome':
      return (
        <g>
          <path d="M25 66 Q16 74 20 83" {...STROKE} />
          <g className="m-wave">
            <path d="M95 62 Q107 54 106 42" {...STROKE} />
            <circle cx={106} cy={39} r={4} fill={BODY} stroke={LINE} strokeWidth={2.2} />
          </g>
        </g>
      );
    case 'celebrating':
      return (
        <g>
          <path d="M27 58 Q15 48 17 35" {...STROKE} />
          <circle cx={17} cy={32} r={4} fill={BODY} stroke={LINE} strokeWidth={2.2} />
          <path d="M93 58 Q105 48 103 35" {...STROKE} />
          <circle cx={103} cy={32} r={4} fill={BODY} stroke={LINE} strokeWidth={2.2} />
          <Sparkle x={10} y={14} className="m-twinkle" />
          <Sparkle x={108} y={16} className="m-twinkle m-twinkle-2" />
          <circle cx={30} cy={16} r={2.4} fill={CHEEK} className="m-twinkle m-twinkle-2" />
          <circle cx={92} cy={10} r={2.4} fill={ACCENT} className="m-twinkle" />
        </g>
      );
    case 'learning':
      // Ôm cuốn sách mở trước bụng
      return (
        <g>
          <path d="M60 84 Q48 78 34 81 L34 99 Q48 96 60 102 Z" fill="white" stroke={LINE} strokeWidth={2.4} strokeLinejoin="round" />
          <path d="M60 84 Q72 78 86 81 L86 99 Q72 96 60 102 Z" fill="white" stroke={LINE} strokeWidth={2.4} strokeLinejoin="round" />
          <path d="M40 87 Q47 85 54 88 M66 88 Q73 85 80 87" {...STROKE} strokeWidth={1.6} />
          <path d="M25 70 Q24 82 34 86" {...STROKE} />
          <path d="M95 70 Q96 82 86 86" {...STROKE} />
        </g>
      );
    case 'thinking':
      // Một tay chống cằm
      return (
        <g>
          <path d="M25 66 Q16 74 20 83" {...STROKE} />
          <path d="M94 72 Q88 84 74 81" {...STROKE} />
          <circle cx={72} cy={80} r={3.8} fill={BODY} stroke={LINE} strokeWidth={2.2} />
        </g>
      );
    case 'encouraging':
      // Tay trái cầm loa, tay phải nắm lại giơ lên
      return (
        <g>
          <circle cx={27} cy={58} r={4.2} fill={BODY} stroke={LINE} strokeWidth={2.2} />
          <path d="M95 64 Q106 56 104 45" {...STROKE} />
          <circle cx={104} cy={41} r={4.6} fill={BODY} stroke={LINE} strokeWidth={2.2} />
          <Sparkle x={112} y={28} className="m-twinkle" />
        </g>
      );
    case 'sleeping':
      return (
        <g>
          <path d="M25 70 Q18 78 23 85" {...STROKE} />
          <path d="M95 70 Q102 78 97 85" {...STROKE} />
          <text x={88} y={30} className="m-zzz" fill={LINE} fontSize={13} fontWeight={800}>
            z
          </text>
          <text x={98} y={20} className="m-zzz m-zzz-2" fill={LINE} fontSize={17} fontWeight={800}>
            Z
          </text>
        </g>
      );
    default:
      // happy: hai tay dang nhẹ ra, lấp lánh quanh đầu
      return (
        <g>
          <path d="M25 64 Q14 68 13 78" {...STROKE} />
          <path d="M95 64 Q106 68 107 78" {...STROKE} />
          <Sparkle x={14} y={30} className="m-twinkle" />
          <Sparkle x={104} y={26} className="m-twinkle m-twinkle-2" />
        </g>
      );
  }
}

/** Ngôi sao bốn cánh nhỏ — dấu lấp lánh dùng quanh linh vật. */
function Sparkle({ x, y, className = '' }: { x: number; y: number; className?: string }): JSX.Element {
  return (
    <path
      className={className}
      d={`M${x} ${y - 6} Q${x + 1} ${y - 1} ${x + 6} ${y} Q${x + 1} ${y + 1} ${x} ${y + 6} Q${x - 1} ${y + 1} ${x - 6} ${y} Q${x - 1} ${y - 1} ${x} ${y - 6} Z`}
      fill={ACCENT}
    />
  );
}

/**
 * Trạng thái đang tải có linh vật — dùng khi cả một vùng lớn chưa có gì để vẽ (bắt đầu
 * phiên học, mở Theme Studio). Danh sách và thẻ vẫn dùng `Skeleton` để giữ đúng chỗ.
 */
export function MascotLoader({ label }: { label: string }): JSX.Element {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10" role="status" aria-live="polite">
      <ChibiMascot mood="thinking" size="md" />
      <p className="flex items-center gap-1 text-sm text-content-muted">
        {label}
        <span className="inline-flex gap-0.5" aria-hidden>
          <span className="h-1 w-1 animate-pulse rounded-full bg-brand" />
          <span className="h-1 w-1 animate-pulse rounded-full bg-brand [animation-delay:150ms]" />
          <span className="h-1 w-1 animate-pulse rounded-full bg-brand [animation-delay:300ms]" />
        </span>
      </p>
    </div>
  );
}

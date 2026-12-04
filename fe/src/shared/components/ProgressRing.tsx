import type { ReactNode } from 'react';

/**
 * Vòng tiến độ — bản tròn của `ProgressBar`, cho chỗ cần một con số nổi bật ở giữa
 * (tỷ lệ đúng của một phiên học, phần trăm mục tiêu).
 *
 * Màu và nét lấy từ token như thanh tiến độ. `label` bắt buộc vì cùng lý do với
 * `ProgressBar`: chữ ở giữa vòng là một phần tử khác, không có gì nối nó với vòng.
 */
export function ProgressRing({
  percent,
  label,
  size = 96,
  stroke = 10,
  done = false,
  children,
}: {
  percent: number;
  label: string;
  /** Đường kính tính bằng px. */
  size?: number;
  stroke?: number;
  done?: boolean;
  /** Nội dung đặt giữa vòng; bỏ trống thì hiện phần trăm. */
  children?: ReactNode;
}): JSX.Element {
  const clamped = Math.min(100, Math.max(0, percent));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-sunken" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
          className={`transition-[stroke-dashoffset] duration-700 ease-out ${done ? 'stroke-success' : 'stroke-brand'}`}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-lg font-bold tabular-nums text-content">
        {children ?? `${Math.round(clamped)}%`}
      </span>
    </div>
  );
}

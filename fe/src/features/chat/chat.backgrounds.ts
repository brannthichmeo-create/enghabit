import type { ChatBackground } from '@enghabit/shared';

/**
 * Cách vẽ từng nền khung chat (khoá ở `CHAT_BACKGROUNDS` của shared).
 *
 * Chỉ dùng TOKEN màu, không mã màu cố định: nền tự đổi theo theme và chế độ tối, và bong
 * bóng tin (`bg-brand`, `bg-sunken` có viền) vẫn nổi trên mọi nền. Chữ nằm thẳng trên nền
 * (dòng thời gian, "Đã xem") đặt trong viên `bg-surface/85` nên đọc được trên nền nào cũng vậy.
 *
 * Hoạ tiết chấm và ô vuông vẽ bằng gradient của `--line` — không có tệp ảnh nào.
 */
export const CHAT_BACKGROUND_STYLES: Record<ChatBackground, { label: string; className: string }> =
  {
    default: { label: 'Mặc định', className: 'bg-surface' },
    brand: { label: 'Màu chủ đạo', className: 'bg-brand-soft' },
    sky: { label: 'Bầu trời', className: 'bg-sky-soft' },
    blush: { label: 'Hoa đào', className: 'bg-blush-soft' },
    mint: { label: 'Bạc hà', className: 'bg-success-soft' },
    sunny: { label: 'Nắng sớm', className: 'bg-accent-soft' },
    dots: {
      label: 'Chấm bi',
      className:
        'bg-surface bg-[radial-gradient(rgb(var(--line))_1.5px,transparent_1.5px)] bg-[length:18px_18px]',
    },
    grid: {
      label: 'Ô vuông',
      className:
        'bg-surface bg-[linear-gradient(rgb(var(--line)/0.7)_1px,transparent_1px),linear-gradient(90deg,rgb(var(--line)/0.7)_1px,transparent_1px)] bg-[length:22px_22px]',
    },
  };

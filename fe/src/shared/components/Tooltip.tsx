import { cloneElement, useId, type ReactElement } from 'react';

/**
 * Chú thích nhỏ hiện khi rê chuột HOẶC focus bằng bàn phím vào phần tử bên trong.
 *
 * Thay cho thuộc tính `title` ở những chỗ cần chú thích rõ ràng: `title` không hiện khi
 * focus bằng bàn phím, không hiện trên màn hình cảm ứng, và hiện chậm theo kiểu của hệ
 * điều hành. Phần tử con được gắn `aria-describedby` nên trình đọc màn hình đọc kèm.
 *
 * Chú thích chỉ BỔ SUNG — đừng đặt thông tin duy nhất của một nút vào đây, vì trên
 * điện thoại không có rê chuột.
 */
export function Tooltip({
  content,
  side = 'top',
  children,
}: {
  content: string;
  side?: 'top' | 'bottom';
  /** Đúng MỘT phần tử focus được (nút, liên kết). */
  children: ReactElement<{ 'aria-describedby'?: string }>;
}): JSX.Element {
  const id = useId();

  return (
    <span className="group/tooltip relative inline-flex">
      {cloneElement(children, { 'aria-describedby': id })}
      <span
        id={id}
        role="tooltip"
        className={`pointer-events-none absolute left-1/2 z-40 w-max max-w-56 -translate-x-1/2 scale-95 rounded-lg bg-ink px-2.5 py-1.5 text-xs font-medium text-surface opacity-0 shadow-lg transition-[opacity,transform] duration-150 group-focus-within/tooltip:scale-100 group-focus-within/tooltip:opacity-100 group-hover/tooltip:scale-100 group-hover/tooltip:opacity-100 ${
          side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'
        }`}
      >
        {content}
      </span>
    </span>
  );
}

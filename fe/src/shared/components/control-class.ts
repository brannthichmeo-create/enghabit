/**
 * Dáng chung của ô nhập: Input, Textarea, PasswordInput và nút mở của Select.
 *
 * Tách ra file riêng vì `Select.tsx` cũng cần, mà `ui.tsx` lại re-export `Select` — để hằng
 * số này trong `ui.tsx` là hai file import lẫn nhau.
 */
export const CONTROL_CLASS =
  'ui-control mt-1.5 w-full rounded-lg border border-line-control bg-surface px-3 py-2 text-sm text-content outline-none transition-colors placeholder:text-content-muted focus:border-brand focus:ring-4 focus:ring-brand/10';

import type { TranslateFn } from '../../shared/i18n/language';

/**
 * Nhãn công cụ và tên nguồn dữ liệu do backend gửi kèm câu trả lời (`toolUsage.label`,
 * `sources[].title` loại `DATA`).
 *
 * Đây là danh mục CỐ ĐỊNH trong `be/src/modules/ai/tools`, không phải nội dung người dùng
 * soạn, nên dịch được — nhưng chỉ dịch đúng các chuỗi có trong danh sách. Nguồn mang tên
 * riêng ("Bộ thẻ: IELTS Band 7") là dữ liệu động, hiện nguyên văn.
 *
 * Thêm công cụ mới ở backend thì thêm nhãn vào đây và bản dịch vào `en.ts`.
 */
const KNOWN = new Set([
  'Tìm bộ thẻ',
  'Đọc bộ thẻ',
  'Tra từ trong bộ thẻ',
  'Đọc thống kê học tập',
  'Đọc báo cáo theo khoảng ngày',
  'Đọc tiến độ mục tiêu',
  'Đọc thói quen',
  'Đọc tình trạng ôn tập',
  'Đọc các thẻ trả lời sai gần đây',
  'Xem danh sách tính năng',
  'Tra tài liệu hướng dẫn',
  'Ghi nhớ thông tin học tập',
  'Thư viện',
  'Thống kê học tập',
  'Báo cáo học tập',
  'Mục tiêu',
  'Thói quen',
  'Ôn tập',
  'Lịch sử học và ôn',
]);

export function aiLabel(t: TranslateFn, text: string): string {
  return KNOWN.has(text) ? t(text) : text;
}

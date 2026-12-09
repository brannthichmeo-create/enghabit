import { AiIntent } from '@enghabit/shared';
import { normalizeText } from './text-normalize.js';

/**
 * Câu hỏi gợi ý tiếp theo — chọn từ bảng theo ý định, không gọi mô hình thêm lượt nữa:
 * thêm một lượt gọi chỉ để gợi ý là bắt người dùng chờ gấp đôi trên mô hình chạy tại chỗ.
 */
const BY_INTENT: Partial<Record<AiIntent, string[]>> = {
  [AiIntent.PROGRESS_ANALYSIS]: ['Hôm nay mình nên ôn những gì?', 'So với tuần trước thì sao?', 'Gợi ý cách giữ chuỗi ngày học'],
  [AiIntent.STUDY_PLAN]: ['Lập kế hoạch học 7 ngày cho mình', 'Mỗi ngày nên học bao nhiêu từ mới?', 'Hôm nay mình nên ôn những gì?'],
  [AiIntent.LEARNING_ADVICE]: ['Làm sao để nhớ từ vựng lâu hơn?', 'Mình nên học bao lâu mỗi ngày?', 'Đánh giá kết quả học tuần này của mình'],
  [AiIntent.GRAMMAR_HELP]: ['Cho mình thêm bài tập', 'Lỗi thường gặp với cấu trúc này là gì?', 'So sánh thì hiện tại hoàn thành và quá khứ đơn'],
  [AiIntent.VOCABULARY_HELP]: ['Đặt thêm ví dụ với từ này', 'Từ đồng nghĩa và trái nghĩa của nó?', 'Collocation hay đi với từ này?'],
  [AiIntent.WRITING_HELP]: ['Viết lại tự nhiên hơn giúp mình', 'Giải thích các lỗi vừa sửa', 'Cho mình một đề viết ngắn để luyện'],
  [AiIntent.SPEAKING_HELP]: ['Cho mình một đoạn hội thoại mẫu', 'Cách nối âm trong câu này?', 'Trọng âm của từ này rơi vào đâu?'],
  [AiIntent.LISTENING_HELP]: ['Mẹo luyện nghe mỗi ngày', 'Nghe chép chính tả thế nào cho hiệu quả?'],
  [AiIntent.READING_HELP]: ['Kỹ thuật skimming và scanning là gì?', 'Giải thích từ khó trong đoạn này'],
  [AiIntent.SYSTEM_GUIDE]: ['Cách tạo bộ thẻ riêng?', 'Ôn tập theo lịch hoạt động thế nào?', 'Xu dùng để làm gì?'],
  [AiIntent.NAVIGATION_HELP]: ['Ứng dụng có những tính năng nào?', 'Xem thống kê học tập ở đâu?'],
  [AiIntent.GENERAL_QUESTION]: ['Đánh giá kết quả học tuần này của mình', 'Giải thích thì hiện tại hoàn thành', 'Ứng dụng có những tính năng nào?'],
  [AiIntent.OUT_OF_SCOPE]: ['Bạn giúp được mình những gì?', 'Giải thích thì hiện tại hoàn thành'],
};

export function suggestFollowUps(intents: AiIntent[], askedMessage: string): string[] {
  const asked = normalizeText(askedMessage);
  const picked: string[] = [];
  for (const intent of intents) {
    for (const suggestion of BY_INTENT[intent] ?? []) {
      if (picked.length >= 3) return picked;
      if (!picked.includes(suggestion) && normalizeText(suggestion) !== asked) picked.push(suggestion);
    }
  }
  return picked;
}

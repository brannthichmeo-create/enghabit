/**
 * Dữ liệu mẫu cho Bạn bè và Trò chuyện (seed-chat.ts).
 *
 * Mọi người được gọi bằng email. Email phải là tài khoản mặc định (`user@enghabit.com`),
 * một người trong `COMMUNITY_MEMBERS`, hoặc một người trong `CHAT_USERS` dưới đây.
 * Mật khẩu chung: A1234567.
 *
 * Bố cục được chọn để mở `/chat` bằng `user@enghabit.com` là thấy đủ mọi trạng thái:
 *  - Mai: cuộc DÀI (hơn 30 tin, để thử tải tin cũ khi cuộn lên), có ảnh, 2 tin CHƯA ĐỌC.
 *  - Khoa: tin cuối là của mình, Khoa ĐÃ XEM.
 *  - Nam: tin cuối là của mình, Nam CHƯA XEM, có tệp đính kèm.
 *  - Lan: cuộc cũ, đã đọc hết.
 *  - Thảo: đã là bạn nhưng CHƯA nhắn — hiện ở mục "Bắt đầu trò chuyện".
 *  - Quang gửi lời mời tới mình (tab Yêu cầu kết bạn), mình gửi lời mời tới Chi (tab Đã gửi).
 *  - Long ↔ Hà: không có tin nào.
 * Đăng nhập bằng mai.nguyen@enghabit.com để xem phía bên kia và thử nhắn qua lại. Cuộc
 * Mai ↔ Thảo có sẵn cảm xúc thả vào tin và một tin đã thu hồi.
 */

import type { ChatReactionKey } from '@enghabit/shared';

export const CHAT_USERS = [
  { email: 'mai.nguyen@enghabit.com', name: 'Nguyễn Thanh Mai' },
  { email: 'khoa.hoang@enghabit.com', name: 'Hoàng Đăng Khoa' },
  { email: 'thao.dang@enghabit.com', name: 'Đặng Phương Thảo' },
  { email: 'quang.ly@enghabit.com', name: 'Lý Minh Quang' },
] as const;

const ME = 'user@enghabit.com';
const MAI = 'mai.nguyen@enghabit.com';
const KHOA = 'khoa.hoang@enghabit.com';
const THAO = 'thao.dang@enghabit.com';
const QUANG = 'quang.ly@enghabit.com';
const LAN = 'lan.vu@enghabit.com';
const NAM = 'nam.do@enghabit.com';
const LONG = 'long.tran@enghabit.com';
const HA = 'ha.le@enghabit.com';
const CHI = 'chi.bui@enghabit.com';

export interface FriendshipSeed {
  from: string;
  to: string;
  accepted: boolean;
  daysAgo: number;
}

export const FRIENDSHIPS: FriendshipSeed[] = [
  { from: ME, to: MAI, accepted: true, daysAgo: 20 },
  { from: KHOA, to: ME, accepted: true, daysAgo: 15 },
  { from: ME, to: LAN, accepted: true, daysAgo: 30 },
  { from: NAM, to: ME, accepted: true, daysAgo: 12 },
  { from: THAO, to: ME, accepted: true, daysAgo: 2 },
  { from: MAI, to: KHOA, accepted: true, daysAgo: 18 },
  { from: MAI, to: THAO, accepted: true, daysAgo: 9 },
  { from: KHOA, to: QUANG, accepted: true, daysAgo: 7 },
  { from: LONG, to: HA, accepted: true, daysAgo: 25 },
  { from: QUANG, to: ME, accepted: false, daysAgo: 1 },
  { from: ME, to: CHI, accepted: false, daysAgo: 3 },
];

export interface MessageSeed {
  /** Người gửi: `a` hoặc `b` của cuộc. */
  by: 'a' | 'b';
  /** Số phút tính lùi từ lúc chạy seed. */
  minutesAgo: number;
  body: string;
  /** Tệp mẫu do seed tự sinh. */
  attachment?: 'image' | 'text';
  /** Cảm xúc thả vào tin, mỗi người tối đa một (khoá trong `CHAT_REACTIONS`). */
  reactions?: Array<{ by: 'a' | 'b'; reaction: ChatReactionKey }>;
  /** Người gửi đã thu hồi tin — ghi như máy chủ ghi: nội dung rỗng, có `unsent_at`. */
  unsent?: boolean;
}

export interface ConversationSeed {
  a: string;
  b: string;
  messages: MessageSeed[];
  /** Số tin cuối của `b` mà `a` CHƯA đọc. Mặc định 0 = `a` đã đọc hết. */
  unreadForA?: number;
  /** `b` đã đọc tin cuối của `a` chưa. Mặc định có. */
  seenByB?: boolean;
}

const DAY = 24 * 60;

/** Mai và mình đố nhau từ vựng — đủ dài để cuộn lên tải thêm tin cũ. */
const QUIZ_WORDS: Array<[string, string]> = [
  ['diligent', 'siêng năng, chăm chỉ'],
  ['reluctant', 'miễn cưỡng, không sẵn lòng'],
  ['ambiguous', 'mơ hồ, có thể hiểu nhiều nghĩa'],
  ['thrive', 'phát triển mạnh, thịnh vượng'],
  ['meticulous', 'tỉ mỉ, kỹ lưỡng'],
  ['postpone', 'hoãn lại'],
  ['inevitable', 'không thể tránh khỏi'],
  ['commute', 'đi lại hằng ngày (giữa nhà và nơi làm/học)'],
  ['resilient', 'kiên cường, mau phục hồi'],
  ['benevolent', 'nhân từ, tốt bụng'],
  ['scrutinize', 'xem xét kỹ lưỡng'],
  ['tedious', 'tẻ nhạt, chán ngắt'],
];

function quizMessages(startMinutesAgo: number): MessageSeed[] {
  const out: MessageSeed[] = [];
  QUIZ_WORDS.forEach(([word, meaning], index) => {
    const t = startMinutesAgo - index * 3;
    out.push({ by: 'b', minutesAgo: t, body: `"${word}" nghĩa là gì?` });
    out.push({ by: 'a', minutesAgo: t - 1, body: meaning });
  });
  return out;
}

export const CONVERSATIONS: ConversationSeed[] = [
  {
    a: ME,
    b: MAI,
    unreadForA: 2,
    messages: [
      { by: 'b', minutesAgo: 3 * DAY + 120, body: 'Anh ơi, tối nay ôn từ vựng IELTS cùng em không?' },
      { by: 'a', minutesAgo: 3 * DAY + 115, body: 'Ok em, 9 giờ nhé. Mình đố nhau theo bộ "Academic Words" đi.' },
      { by: 'b', minutesAgo: 3 * DAY + 114, body: 'Dạ được 👍' },
      { by: 'b', minutesAgo: 3 * DAY - 60, body: 'Bắt đầu nha! Em hỏi trước.' },
      ...quizMessages(3 * DAY - 62),
      { by: 'a', minutesAgo: 3 * DAY - 100, body: 'Đúng hết 12 câu rồi nhé 😎' },
      { by: 'b', minutesAgo: 3 * DAY - 101, body: 'Ghê thật. Mai em đố tiếp bộ khác.' },
      { by: 'a', minutesAgo: 2 * DAY, body: 'Hôm nay em ôn chưa? Chuỗi của anh được 10 ngày rồi.' },
      { by: 'b', minutesAgo: 2 * DAY - 30, body: 'Em ôn rồi ạ, được 25 thẻ.' },
      { by: 'b', minutesAgo: 2 * DAY - 31, body: 'Gửi anh sơ đồ cách em chia thẻ theo ngày nè', attachment: 'image' },
      { by: 'a', minutesAgo: 2 * DAY - 40, body: 'Hay đấy, để anh thử chia giống vậy.' },
      { by: 'b', minutesAgo: 25, body: 'Anh ơi, "procrastinate" với "postpone" khác nhau thế nào ạ?' },
      { by: 'b', minutesAgo: 24, body: 'Em thấy từ điển dịch đều là "trì hoãn" 🤔' },
    ],
  },
  {
    a: ME,
    b: KHOA,
    messages: [
      { by: 'b', minutesAgo: DAY + 300, body: 'Chào Minh Anh, mình là Khoa, bạn cùng lớp tiếng Anh thứ Bảy nè.' },
      { by: 'a', minutesAgo: DAY + 290, body: 'À chào Khoa! Hôm trước thầy giao bài nghe Unit 5 phải không?' },
      { by: 'b', minutesAgo: DAY + 288, body: 'Đúng rồi, nộp trước thứ Sáu.' },
      { by: 'b', minutesAgo: DAY + 287, body: 'Bạn nghe phần 3 chưa? Mình nghe 3 lần vẫn sót mấy chỗ.' },
      { by: 'a', minutesAgo: 90, body: 'Mình xong rồi, phần 3 nói tốc độ nhanh thật. Bật 0.75x là nghe rõ hơn đấy.' },
    ],
  },
  {
    a: ME,
    b: NAM,
    seenByB: false,
    messages: [
      { by: 'b', minutesAgo: 5 * DAY, body: 'Bạn có danh sách phrasal verbs hay gặp không, cho mình xin với.' },
      { by: 'a', minutesAgo: 5 * DAY - 10, body: 'Có, để mình tìm lại rồi gửi.' },
      { by: 'a', minutesAgo: 40, body: 'Đây nhé, 20 cụm hay gặp nhất trong đề thi.', attachment: 'text' },
    ],
  },
  {
    a: ME,
    b: LAN,
    messages: [
      { by: 'a', minutesAgo: 10 * DAY, body: 'Chị Lan ơi, chị học lên cấp 6 nhanh vậy, có bí quyết gì không ạ?' },
      { by: 'b', minutesAgo: 10 * DAY - 20, body: 'Chị chỉ ôn đều mỗi tối 15 phút thôi em. Quan trọng là không bỏ ngày nào.' },
      { by: 'b', minutesAgo: 10 * DAY - 21, body: 'Với lại thẻ nào sai thì chị ôn lại ngay trong ngày.' },
      { by: 'a', minutesAgo: 10 * DAY - 30, body: 'Dạ em cảm ơn chị!' },
    ],
  },
  {
    a: MAI,
    b: KHOA,
    messages: [
      { by: 'a', minutesAgo: 6 * DAY, body: 'Khoa ơi, nhóm lớp thứ Bảy có tài liệu ngữ pháp không?' },
      { by: 'b', minutesAgo: 6 * DAY - 15, body: 'Có, trong tab Tài liệu nhóm ấy Mai.' },
      { by: 'a', minutesAgo: 6 * DAY - 16, body: 'Thấy rồi, cảm ơn nha!' },
    ],
  },
  {
    // Cảm xúc và tin đã thu hồi — để thử ngay các thao tác trên một tin (đăng nhập bằng Mai).
    a: MAI,
    b: THAO,
    messages: [
      { by: 'b', minutesAgo: 2 * DAY - 60, body: 'Chào bạn, cảm ơn đã đồng ý kết bạn nha!', reactions: [{ by: 'a', reaction: 'love' }] },
      { by: 'a', minutesAgo: 2 * DAY - 65, body: 'Chào Thảo! Mai thấy bạn đứng top bảng xếp hạng tuần luôn.' },
      { by: 'b', minutesAgo: 2 * DAY - 66, body: 'Hihi may thôi, tuần này mình ôn hơi chăm 😆', reactions: [{ by: 'a', reaction: 'haha' }] },
      { by: 'a', minutesAgo: 2 * DAY - 70, body: '', unsent: true },
      { by: 'a', minutesAgo: 2 * DAY - 71, body: 'Bạn ôn bằng chế độ Nối từ hay Flashcard?' },
      {
        by: 'b',
        minutesAgo: 2 * DAY - 80,
        body: 'Nối từ là chính, nhanh mà vui. Thẻ nào sai mình mới mở Flashcard xem lại.',
        reactions: [
          { by: 'a', reaction: 'like' },
          { by: 'b', reaction: 'love' },
        ],
      },
    ],
  },
];

/** Nội dung tệp văn bản mẫu (đính kèm `text`). */
export const SAMPLE_TEXT_FILE = {
  fileName: 'phrasal-verbs-thuong-gap.txt',
  content: [
    'give up - từ bỏ',
    'look after - chăm sóc',
    'put off - trì hoãn',
    'carry on - tiếp tục',
    'find out - tìm ra',
    'turn down - từ chối',
    'come up with - nghĩ ra',
    'get over - vượt qua',
    'run out of - hết, cạn',
    'look forward to - mong chờ',
  ].join('\n'),
};

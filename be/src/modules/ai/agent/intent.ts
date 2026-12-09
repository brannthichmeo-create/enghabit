import { AiIntent } from '@enghabit/shared';
import { normalizeText } from './text-normalize.js';

/**
 * Nhận diện ý định — bước ĐỊNH HƯỚNG, không phải bước quyết định.
 *
 * Kết quả dùng cho ba việc: chọn loại tài liệu ưu tiên khi tìm (RAG), quyết định có lấy
 * sẵn số liệu học tập trước khi hỏi mô hình hay không, và thu gọn bộ công cụ đưa cho mô
 * hình. Không quyết định câu trả lời: mô hình vẫn tự chọn công cụ, và ý định cuối cùng
 * còn được bổ sung từ những công cụ nó thật sự gọi (xem `intentsFromTools`). Nhờ vậy câu
 * diễn đạt lạ không khớp từ khoá nào vẫn đi đúng đường — chỉ chậm hơn một nhịp.
 *
 * Chạy trên văn bản đã bỏ dấu, nên "on tap" và "ôn tập" như nhau.
 */

interface Rule {
  intent: AiIntent;
  patterns: RegExp[];
}

/* Mẫu viết trên văn bản đã chuẩn hoá (chữ thường, không dấu, chỉ chữ/số/khoảng trắng). */
const RULES: Rule[] = [
  {
    intent: AiIntent.PROGRESS_ANALYSIS,
    patterns: [
      /\b(tien do|ket qua hoc|thong ke|bao cao|danh gia)\b/,
      /\b(chuoi ngay|streak|cap do|level|xp)\b/,
      /\bhoc (duoc|bao nhieu|it|nhieu)\b/,
      /\b(tuan nay|thang nay|hom nay|hom qua|tuan truoc|thang truoc)\b.*\b(hoc|on|lam)\b/,
      /\b(da|minh|toi|em) (hoc|on) (duoc|bao nhieu|chua)\b/,
      /\b(ty le|ti le) (dung|hoan thanh)\b/,
      /\b(my|our) (progress|stats|streak)\b/,
    ],
  },
  {
    intent: AiIntent.STUDY_PLAN,
    patterns: [/\b(ke hoach|lo trinh|lich hoc|plan|schedule)\b/, /\bnen (hoc|on) (gi|cai gi|bao nhieu)\b/, /\bmuc tieu (hang|moi) ngay\b/],
  },
  {
    intent: AiIntent.LEARNING_ADVICE,
    patterns: [
      /\b(lam sao|cach nao|phuong phap|meo|bi quyet|loi khuyen)\b.*\b(hoc|nho|ghi nho|duy tri|tien bo)\b/,
      /\b(mat dong luc|chan hoc|luoi hoc|nan|khong nho noi|hay quen|quen tu)\b/,
      /\b(dong luc|ghi nho|tri nho|thoi quen hoc)\b/,
    ],
  },
  {
    intent: AiIntent.NAVIGATION_HELP,
    patterns: [/\b(o dau|cho nao|trang nao|man hinh nao|muc nao|mo .* o dau|tim .* o dau|where)\b/],
  },
  {
    intent: AiIntent.SYSTEM_GUIDE,
    patterns: [
      /\b(enghabit|eng habit|ung dung|app|he thong|tinh nang|chuc nang)\b/,
      /\b(cach|lam the nao|huong dan|lam sao) .*\b(tao|them|xoa|sua|dat|bat|tat|dung|su dung|chia se|mua|doi|diem danh)\b/,
      /\b(bo the|the hoc|flashcard|thu vien|on tap|thoi quen|muc tieu|nhom lop|cua hang|xu(?! ly)|diem danh|nhiem vu|vat pham|bang xep hang|viec can lam|thong bao|theme)\b/,
    ],
  },
  {
    intent: AiIntent.GRAMMAR_HELP,
    patterns: [
      /\b(ngu phap|grammar|tense|cau truc|menh de|bi dong|chu dong|cau so sanh|cau dieu kien|gioi tu|mao tu|dong tu khuyet thieu)\b/,
      /\b(cac thi|thi (hien tai|qua khu|tuong lai)|thi nao)\b/,
      /\b(present|past|future) (simple|continuous|perfect)\b/,
      /\b(conditional|passive|relative clause|article|preposition|modal verb|gerund|infinitive)\b/,
      /\b(khac nhau|phan biet|khi nao dung)\b.*\b(thi|cau truc|has|have|had|will|going to|been)\b/,
    ],
  },
  {
    intent: AiIntent.VOCABULARY_HELP,
    patterns: [
      /\b(tu vung|nghia|nghia la|dich|phien am|ipa|dong nghia|trai nghia|synonym|antonym|collocation|tu loai|tu nay)\b/,
      /\bmeaning of\b|\bwhat does .* mean\b/,
      /\b(phan biet|khac nhau)\b.*\b(tu|word)\b/,
    ],
  },
  {
    intent: AiIntent.READING_HELP,
    patterns: [/\b(doc hieu|reading|doan van|bai doc|passage|skimming|scanning)\b/],
  },
  {
    intent: AiIntent.WRITING_HELP,
    patterns: [/\b(viet (cau|doan|bai|email|thu|luan)|luyen viet|ky nang viet|writing|sua (cau|bai|loi)|chua (bai|loi)|kiem tra (ngu phap|cau)|essay|paragraph|cau nay (dung|sai))\b/],
  },
  {
    intent: AiIntent.LISTENING_HELP,
    patterns: [/\b(luyen nghe|ky nang nghe|nghe hieu|nghe tieng anh|nghe kem|listening|podcast|chep chinh ta|dictation)\b/],
  },
  {
    intent: AiIntent.SPEAKING_HELP,
    patterns: [/\b(phat am|luyen noi|ky nang noi|noi tieng anh|speaking|pronounce|pronunciation|trong am|noi am|ngu dieu|hoi thoai|giao tiep|intonation)\b/],
  },
];

/** Chủ đề rõ ràng nằm ngoài phạm vi học tiếng Anh và ứng dụng. */
const OUT_OF_SCOPE = /\b(thoi tiet|bong da|chung khoan|tien ao|bitcoin|chinh tri|bau cu|xo so|viet code|lap trinh|javascript|python|hack|mat khau cua|tinh yeu|boi bai|tu vi|chua benh|thuoc)\b/;

/**
 * Câu xã giao ("cảm ơn", "chào bạn", "ok nhé"). Ngắn như câu nối tiếp nhưng không mang
 * chủ đề nào: coi là nối tiếp thì "cảm ơn" đứng ở trang Tổng quan kéo theo cả bảng số liệu.
 */
const SMALL_TALK = /^(cam on|thank|thanks|thank you|thx|chao|xin chao|hello|hi|hey|tam biet|bye|ok|oke|okay|uh|u|vang|da|tot qua|hay qua|tuyet)( (ban|nhe|nha|nhieu|a|ah|nhe ban|you|em|tro ly|be habit|habit))*$/;

/** Câu ngắn kiểu "còn tuần trước?", "giải thích thêm" — nối tiếp câu trước. */
const FOLLOW_UP = /^(con|vay|the|thi sao|tiep|them|giai thich them|vi du|cho vi du|tai sao|sao vay|ok|uh|u|vang|dung roi|nua)\b|\b(nua|thi sao|the con|con .* thi sao)$/;

/** Ý định theo trang đang mở — chỉ dùng để nghiêng lựa chọn khi câu hỏi mơ hồ. */
function intentFromPage(page: string | undefined): AiIntent | null {
  if (!page) return null;
  if (page === '/' || page.startsWith('/report')) return AiIntent.PROGRESS_ANALYSIS;
  if (page.startsWith('/library') || page.startsWith('/learn') || page.startsWith('/review')) return AiIntent.VOCABULARY_HELP;
  if (page.startsWith('/goals') || page.startsWith('/habits')) return AiIntent.STUDY_PLAN;
  return null;
}

export interface IntentResult {
  intents: AiIntent[];
  /** Câu nối tiếp câu trước, không mang chủ đề riêng. */
  isFollowUp: boolean;
  /** Câu xã giao — không cần tài liệu, công cụ hay số liệu. */
  isSmallTalk: boolean;
}

export function detectIntents(
  message: string,
  options: { page?: string; previousIntents?: AiIntent[] } = {},
): IntentResult {
  const text = normalizeText(message);
  const found = new Set<AiIntent>();

  if (SMALL_TALK.test(text)) return { intents: [AiIntent.GENERAL_QUESTION], isFollowUp: false, isSmallTalk: true };

  for (const rule of RULES) {
    if (rule.patterns.some((pattern) => pattern.test(text))) found.add(rule.intent);
  }

  const wordCount = text ? text.split(' ').length : 0;
  const isFollowUp = found.size === 0 && (FOLLOW_UP.test(text) || wordCount <= 4);

  if (found.size === 0 && isFollowUp && options.previousIntents?.length) {
    // "Còn tuần trước thì sao?" — kế thừa chủ đề của lượt trước thay vì coi là câu hỏi chung.
    for (const intent of options.previousIntents) if (intent !== AiIntent.GENERAL_QUESTION) found.add(intent);
  }

  if (found.size === 0 && OUT_OF_SCOPE.test(text)) found.add(AiIntent.OUT_OF_SCOPE);

  if (found.size === 0) {
    const fromPage = intentFromPage(options.page);
    if (fromPage && isFollowUp) found.add(fromPage);
  }

  if (found.size === 0) found.add(AiIntent.GENERAL_QUESTION);

  // Hỏi kế hoạch học mà không dựa trên số liệu thật là kế hoạch chung chung — kéo theo
  // phân tích tiến độ để Agent lấy dữ liệu trước.
  if (found.has(AiIntent.STUDY_PLAN)) found.add(AiIntent.PROGRESS_ANALYSIS);

  return { intents: [...found], isFollowUp, isSmallTalk: false };
}

/** Ý định suy ra từ công cụ mô hình đã gọi — bổ sung cho phần đoán theo câu chữ. */
export function intentsFromTools(toolIntents: AiIntent[], detected: AiIntent[]): AiIntent[] {
  const merged = new Set<AiIntent>(detected);
  for (const intent of toolIntents) merged.add(intent);
  if (merged.size > 1) merged.delete(AiIntent.GENERAL_QUESTION);
  return [...merged];
}

/** Ý định cần số liệu học tập thật của người học. */
export function needsLearningData(intents: AiIntent[]): boolean {
  return intents.includes(AiIntent.PROGRESS_ANALYSIS) || intents.includes(AiIntent.STUDY_PLAN);
}

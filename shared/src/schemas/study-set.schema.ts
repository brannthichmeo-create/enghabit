import { z } from 'zod';
import { StudySetReportStatus, StudySetVisibility, VocabLevel } from '../constants/enums.js';
import { CARD_IMPORT_MAX_ROWS, STUDY_SET_SEARCH_MAX_LENGTH } from '../study/study.js';
import { base64ByteLength } from '../encoding/base64.js';

/**
 * Thư viện bộ thẻ.
 *
 * Bộ thẻ lưu trong bảng `topics` (mở rộng thêm chủ sở hữu và chế độ hiển thị), thẻ lưu
 * trong `vocabularies`. Bộ của quản trị viên có `ownerId` null và hiện tác giả "Hệ thống".
 * Đặc tả: docs/ke-hoach-hoc-on-flashcard.md.
 */

export const createStudySetSchema = z.object({
  name: z.string().trim().min(1, 'Tên bộ thẻ không được để trống').max(120),
  description: z.string().trim().max(1000, 'Mô tả tối đa 1000 ký tự').optional(),
  level: z.nativeEnum(VocabLevel),
  /**
   * Mặc định RIÊNG TƯ: bộ vừa tạo thường còn trống hoặc đang soạn dở, để công khai sẵn
   * thì người khác mở ra thấy một bộ rỗng.
   */
  visibility: z.nativeEnum(StudySetVisibility).default(StudySetVisibility.PRIVATE),
});
export type CreateStudySetInput = z.infer<typeof createStudySetSchema>;

export const updateStudySetSchema = createStudySetSchema.partial();
export type UpdateStudySetInput = z.infer<typeof updateStudySetSchema>;

/**
 * Ảnh bìa (ảnh minh hoạ) của bộ thẻ — do chính tác giả bộ thẻ tải lên.
 *
 * Lưu MỘT ảnh gốc (đã thu nhỏ ở client, cạnh dài tối đa `STUDY_SET_COVER_MAX_EDGE`) cùng
 * HAI vùng cắt độc lập: một cho màn chi tiết bộ thẻ, một cho thẻ ở màn danh sách. Hai màn
 * có khung khác tỉ lệ nên một vùng cắt chung sẽ cắt mất mặt người ở màn này hoặc màn kia.
 * Vùng cắt tính theo PHẦN TRĂM ảnh gốc và vẽ bằng CSS — không lưu hai ảnh đã cắt, vì
 * lưu ảnh đã cắt thì không chỉnh lại được vùng cắt mà không tải lại ảnh gốc.
 */
export const STUDY_SET_COVER_MAX_EDGE = 1280;
export const STUDY_SET_COVER_MAX_BYTES = 500_000;

/** Tỉ lệ khung (rộng / cao) của từng chế độ hiển thị. FE vẽ khung theo đúng hai số này. */
export const STUDY_SET_COVER_ASPECT = {
  /** Băng ảnh ở đầu màn chi tiết bộ thẻ. */
  detail: 3,
  /** Đầu thẻ ở lưới danh sách (Thư viện, chọn bộ để học, Nội dung học tập). */
  card: 2.5,
} as const;
export type StudySetCoverView = keyof typeof STUDY_SET_COVER_ASPECT;

/** Định dạng nhận. Không nhận SVG: SVG chạy được script, hiển thị lại cho người khác là XSS. */
export const ALLOWED_STUDY_SET_COVER_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;

const percent = z.number().min(0).max(100);

/** Vùng cắt, tính theo % chiều rộng/cao của ảnh gốc (cùng dạng `croppedArea` của react-easy-crop). */
export const coverCropSchema = z
  .object({ x: percent, y: percent, width: percent.positive(), height: percent.positive() })
  .strict()
  .refine((area) => area.x + area.width <= 100.5 && area.y + area.height <= 100.5, {
    message: 'Vùng cắt nằm ngoài ảnh',
  });
export type CoverCrop = z.infer<typeof coverCropSchema>;

/** `null` ở một chế độ = cắt giữa (ảnh lưu trước khi có tính năng cắt). */
export interface StudySetCoverCrops {
  detail: CoverCrop | null;
  card: CoverCrop | null;
}

/**
 * Lưu ảnh bìa. `imageDataUrl` bỏ trống nghĩa là chỉ chỉnh lại vùng cắt của ảnh đang có.
 */
export const studySetCoverSchema = z
  .object({
    imageDataUrl: z.string().min(1).optional(),
    detailCrop: coverCropSchema,
    cardCrop: coverCropSchema,
  })
  .strict();
export type StudySetCoverInput = z.infer<typeof studySetCoverSchema>;

export type ParsedCoverImage =
  | { ok: true; mimeType: (typeof ALLOWED_STUDY_SET_COVER_MIME)[number]; base64: string; byteLength: number }
  | { ok: false; reason: string };

const COVER_DATA_URL = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/;

/** Kiểm tra ảnh bìa — FE gọi trước khi gửi để báo lỗi ngay, BE gọi lại vì API gọi thẳng được. */
export function parseStudySetCoverDataUrl(dataUrl: string): ParsedCoverImage {
  const match = COVER_DATA_URL.exec(dataUrl.trim());
  if (!match) return { ok: false, reason: 'Ảnh không đúng định dạng' };
  const [, mimeType, base64] = match as unknown as [string, string, string];

  if (!ALLOWED_STUDY_SET_COVER_MIME.includes(mimeType as (typeof ALLOWED_STUDY_SET_COVER_MIME)[number])) {
    return { ok: false, reason: 'Chỉ nhận ảnh JPG, PNG hoặc WebP' };
  }
  const byteLength = base64ByteLength(base64);
  if (byteLength === 0) return { ok: false, reason: 'Ảnh rỗng' };
  if (byteLength > STUDY_SET_COVER_MAX_BYTES) {
    return { ok: false, reason: `Ảnh quá lớn (tối đa ${Math.round(STUDY_SET_COVER_MAX_BYTES / 1000)}KB)` };
  }
  return { ok: true, mimeType: mimeType as (typeof ALLOWED_STUDY_SET_COVER_MIME)[number], base64, byteLength };
}

/** Một thẻ. Không có audio — xem mục "Không làm" của đặc tả. */
export const studySetCardSchema = z.object({
  word: z.string().trim().min(1, 'Từ không được để trống').max(100, 'Từ tối đa 100 ký tự'),
  meaning: z.string().trim().min(1, 'Nghĩa không được để trống').max(500, 'Nghĩa tối đa 500 ký tự'),
  phonetic: z.string().trim().max(100, 'Phiên âm tối đa 100 ký tự').optional(),
  example: z.string().trim().max(500, 'Câu ví dụ tối đa 500 ký tự').optional(),
});
export type StudySetCardInput = z.infer<typeof studySetCardSchema>;

export const updateStudySetCardSchema = studySetCardSchema.partial();
export type UpdateStudySetCardInput = z.infer<typeof updateStudySetCardSchema>;

/**
 * Nhập nhiều thẻ một lần. FE đã đọc file và tách thẻ (xem `study/card-import.ts`);
 * BE chỉ nhận danh sách thẻ và kiểm tra lại từng thẻ bằng đúng schema của form thêm thẻ.
 */
export const importStudySetCardsSchema = z.object({
  cards: z
    .array(studySetCardSchema)
    .min(1, 'Không có thẻ hợp lệ nào để nhập')
    .max(CARD_IMPORT_MAX_ROWS, `Mỗi lần nhập tối đa ${CARD_IMPORT_MAX_ROWS} thẻ`),
});
export type ImportStudySetCardsInput = z.infer<typeof importStudySetCardsSchema>;

export interface ImportStudySetCardsResult {
  created: number;
  /** Thẻ trùng với thẻ đã có trong bộ hoặc trùng nhau trong cùng lần nhập. */
  skipped: number;
}

/**
 * Tạo bộ thẻ mới cùng toàn bộ thẻ từ file trong MỘT transaction — gọi hai API nối nhau
 * thì bước nhập thẻ lỗi sẽ để lại một bộ rỗng trong tab Của tôi.
 */
export const importStudySetSchema = z.object({
  set: createStudySetSchema,
  cards: importStudySetCardsSchema.shape.cards,
});
export type ImportStudySetInput = z.infer<typeof importStudySetSchema>;

export interface ImportStudySetResult extends ImportStudySetCardsResult {
  set: StudySetSummary;
}

/**
 * Lọc bộ thẻ theo tiến độ CỦA NGƯỜI ĐANG XEM:
 *   - NEW      chưa học thẻ nào trong bộ;
 *   - LEARNING đã học ít nhất một thẻ nhưng chưa hết;
 *   - DONE     mọi thẻ trong bộ đều đã có lịch ôn.
 * "Đã học" = thẻ có dòng `user_vocab_progress`, cùng định nghĩa với `learnedCount`.
 */
export const StudySetProgressFilter = {
  NEW: 'NEW',
  LEARNING: 'LEARNING',
  DONE: 'DONE',
} as const;
export type StudySetProgressFilter = (typeof StudySetProgressFilter)[keyof typeof StudySetProgressFilter];

/** Số từ đầu bộ gửi kèm mỗi bộ thẻ để vẽ ảnh xem trước trên thẻ ở danh sách. */
export const STUDY_SET_PREVIEW_WORDS = 3;

export const studySetSearchSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
  /** Tìm trong tên và mô tả bộ thẻ công khai. */
  search: z
    .string()
    .trim()
    .max(STUDY_SET_SEARCH_MAX_LENGTH, `Từ khoá tối đa ${STUDY_SET_SEARCH_MAX_LENGTH} ký tự`)
    .optional(),
  level: z.nativeEnum(VocabLevel).optional(),
  progress: z.nativeEnum(StudySetProgressFilter).optional(),
});
export type StudySetSearchInput = z.infer<typeof studySetSearchSchema>;

export const reportStudySetSchema = z.object({
  reason: z.string().trim().min(10, 'Lý do phải có ít nhất 10 ký tự').max(500),
});
export type ReportStudySetInput = z.infer<typeof reportStudySetSchema>;

// --- Kiểu dữ liệu trả về ---

export interface StudySetAuthor {
  /** Null với bộ thẻ "Hệ thống". */
  id: number | null;
  name: string | null;
  isSystem: boolean;
}

/** `reason` viết cho chủ bộ thẻ đọc — đây là dòng hiện ra khi họ mở bộ bị chặn. */
export interface StudySetBlockInfo {
  reason: string;
  blockedAt: string;
}

export interface StudySetSummary {
  id: number;
  name: string;
  description: string | null;
  level: VocabLevel;
  visibility: StudySetVisibility;
  cardCount: number;
  /** Vài từ đầu bộ (theo thứ tự soạn) — chỉ để vẽ ảnh xem trước, không phải danh sách thẻ. */
  previewWords: string[];
  /**
   * Số thẻ người đang xem đã học (có lịch ôn). `null` khi không áp dụng — màn quản trị
   * không học nên không có tiến độ.
   */
  learnedCount: number | null;
  /**
   * Ảnh bìa GỐC do tác giả tải lên, hoặc `null` khi chưa có (thẻ vẽ ảnh xem trước từ chữ).
   * Đường dẫn DƯỚI GỐC API, mang `?v=<updatedAt>` để cache được lâu. Phải tải kèm token
   * (bộ riêng tư cũng có ảnh), nên FE đọc bằng `apiClient` chứ không gắn thẳng vào `<img>`.
   */
  coverUrl: string | null;
  /** Hai vùng cắt của ảnh bìa; `null` khi chưa có ảnh. */
  coverCrop: StudySetCoverCrops | null;
  author: StudySetAuthor;
  isOwner: boolean;
  createdAt: string;
  updatedAt: string;
  /** Chỉ chủ bộ thẻ thấy giá trị này; người khác không bao giờ nhận được bộ đang bị chặn. */
  block: StudySetBlockInfo | null;
}

export interface StudySetCard {
  id: number;
  word: string;
  meaning: string;
  phonetic: string | null;
  example: string | null;
}

/** Tiến độ của NGƯỜI ĐANG XEM với bộ thẻ này — mỗi người một con số riêng. */
export interface StudySetProgress {
  total: number;
  new: number;
  due: number;
  overdue: number;
  weak: number;
  mastered: number;
}

export interface StudySetDetail extends StudySetSummary {
  cards: StudySetCard[];
  progress: StudySetProgress;
  /** Bộ có đủ thẻ để sinh câu trắc nghiệm không. */
  canMultipleChoice: boolean;
  /** Người xem đã gửi báo cáo còn chờ xử lý cho bộ này chưa. */
  hasPendingReport: boolean;
}

// --- Quản trị: báo cáo vi phạm ---

export const adminStudySetReportQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.nativeEnum(StudySetReportStatus).optional(),
});
export type AdminStudySetReportQueryInput = z.infer<typeof adminStudySetReportQuerySchema>;

export const blockStudySetSchema = z.object({
  /** Chủ bộ thẻ đọc đúng câu này, nên viết cho người dùng cuối chứ không phải ghi chú nội bộ. */
  reason: z.string().trim().min(10, 'Lý do phải có ít nhất 10 ký tự').max(500),
});
export type BlockStudySetInput = z.infer<typeof blockStudySetSchema>;

/** Nội dung một bộ thẻ để quản trị viên đọc trước khi chặn. */
export interface AdminStudySetDetail {
  id: number;
  name: string;
  description: string | null;
  level: VocabLevel;
  visibility: StudySetVisibility;
  cardCount: number;
  /** Null với bộ "Hệ thống". */
  owner: { id: number; name: string; username: string } | null;
  block: StudySetBlockInfo | null;
  createdAt: string;
  cards: StudySetCard[];
}

export interface AdminStudySetReportRow {
  id: number;
  reason: string;
  status: StudySetReportStatus;
  createdAt: string;
  resolvedAt: string | null;
  reporter: { id: number; name: string; username: string };
  resolvedBy: string | null;
  studySet: {
    id: number;
    name: string;
    visibility: StudySetVisibility;
    cardCount: number;
    owner: { id: number; name: string; username: string } | null;
    block: StudySetBlockInfo | null;
  };
}

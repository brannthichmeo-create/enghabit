import { z } from 'zod';
import type { LocalDate } from '../date/local-date.js';
import type { ChoiceDirection } from '../study/multiple-choice.js';
import {
  MAX_RESPONSE_MS,
  MULTIPLE_CHOICE_OPTIONS,
  ReviewRating,
  STUDY_BATCH_DEFAULT,
  STUDY_BATCH_MAX,
  StudyGroup,
  StudyMode,
  StudySource,
} from '../study/study.js';
import { idSchema } from './common.schema.js';

/**
 * Học, Ôn tập và Cram Mode — chung một bộ API vì cả ba cùng lấy thẻ và chấm theo một cách.
 * Đặc tả: docs/ke-hoach-hoc-on-flashcard.md.
 */

export const studyQuestionsSchema = z
  .object({
    source: z.nativeEnum(StudySource),
    /** Bắt buộc với Học; Ôn tập bỏ trống thì lấy thẻ từ mọi bộ đang học. */
    setId: idSchema.optional(),
    group: z.nativeEnum(StudyGroup),
    mode: z.nativeEnum(StudyMode),
    limit: z.number().int().min(1).max(STUDY_BATCH_MAX).default(STUDY_BATCH_DEFAULT),
  })
  .superRefine((value, ctx) => {
    if (value.source === StudySource.LEARN && value.setId === undefined) {
      ctx.addIssue({ code: 'custom', path: ['setId'], message: 'Chọn bộ thẻ để học' });
    }
    const isCram = value.source === StudySource.CRAM;
    // Học cả bộ (màn Học không chọn nhóm) hoặc Cram Mode. Ôn tập không chọn bộ nên không có "cả bộ".
    if (value.group === StudyGroup.ALL && value.source === StudySource.REVIEW) {
      ctx.addIssue({ code: 'custom', path: ['group'], message: 'Ôn tập không ôn toàn bộ bộ thẻ' });
    }
    if (isCram && value.group !== StudyGroup.ALL && value.group !== StudyGroup.WEAK) {
      ctx.addIssue({ code: 'custom', path: ['group'], message: 'Cram Mode chỉ ôn toàn bộ hoặc thẻ yếu' });
    }
    if (value.group === StudyGroup.ALL && value.setId === undefined) {
      ctx.addIssue({ code: 'custom', path: ['setId'], message: 'Chọn bộ thẻ để ôn toàn bộ' });
    }
  });
export type StudyQuestionsInput = z.infer<typeof studyQuestionsSchema>;

export const submitAnswerSchema = z
  .object({
    /** Mã câu hỏi do server cấp. Client không đọc được nội dung bên trong. */
    token: z.string().min(1).max(2000),
    /** Chế độ Flashcard. */
    rating: z.nativeEnum(ReviewRating).optional(),
    /** Chế độ trắc nghiệm. */
    choiceIndex: z.number().int().min(0).max(MULTIPLE_CHOICE_OPTIONS - 1).optional(),
    responseMs: z.number().int().min(0).max(MAX_RESPONSE_MS).optional(),
    /** Chỉ phiên Học gửi — dùng để ghi một dòng "hoàn thành phiên" khi kết thúc. */
    sessionKey: z.string().uuid().optional(),
  })
  .refine((value) => (value.rating === undefined) !== (value.choiceIndex === undefined), {
    message: 'Gửi đúng một trong hai: đánh giá hoặc phương án đã chọn',
  });
export type SubmitAnswerInput = z.infer<typeof submitAnswerSchema>;

export const finishSessionSchema = z.object({
  sessionKey: z.string().uuid(),
});
export type FinishSessionInput = z.infer<typeof finishSessionSchema>;

export const reviewHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type ReviewHistoryQueryInput = z.infer<typeof reviewHistoryQuerySchema>;

/** Trò chơi Nối từ: lấy bộ cặp của MỘT bộ thẻ. Query string nên phải coerce. */
export const matchDeckQuerySchema = z.object({
  setId: z.coerce.number().int().positive(),
});
export type MatchDeckQueryInput = z.infer<typeof matchDeckQuerySchema>;

// --- Kiểu dữ liệu trả về ---

/** Một cặp của trò chơi Nối từ. Có cả đáp án — trò chơi không ghi gì nên chấm ở client. */
export interface MatchPair {
  id: number;
  word: string;
  meaning: string;
  phonetic: string | null;
}

export interface MatchDeck {
  setId: number;
  setName: string;
  /** Đã xáo trộn và bỏ cặp trùng từ/nghĩa (`pickMatchPairs`). */
  pairs: MatchPair[];
}

export interface FlashcardQuestion {
  kind: typeof StudyMode.FLASHCARD;
  token: string;
  setId: number;
  setName: string;
  word: string;
  meaning: string;
  phonetic: string | null;
  example: string | null;
}

/** Câu trắc nghiệm — KHÔNG có thẻ nào là đáp án đúng. */
export interface MultipleChoiceQuestionView {
  kind: typeof StudyMode.MULTIPLE_CHOICE;
  token: string;
  setId: number;
  setName: string;
  direction: ChoiceDirection;
  prompt: string;
  /** Chỉ có ở chiều từ → nghĩa: phiên âm thuộc về từ đang hỏi. */
  phonetic: string | null;
  options: string[];
}

export type StudyQuestion = FlashcardQuestion | MultipleChoiceQuestionView;

export interface StudyQuestionsResult {
  questions: StudyQuestion[];
  /** Thẻ bị bỏ qua vì bộ của nó không đủ thẻ để sinh câu trắc nghiệm. */
  skipped: number;
}

export interface AnswerResult {
  /** Null ở chế độ Flashcard — người học tự chấm. */
  isCorrect: boolean | null;
  /** Null ở chế độ Flashcard. */
  correctIndex: number | null;
  correctAnswer: string;
  /** Null ở Cram Mode — lịch ôn không đổi. */
  nextReviewDate: LocalDate | null;
  intervalDays: number | null;
  /** true nghĩa là câu này đã được ghi từ trước (bấm hai lần, mạng gửi lại). */
  duplicate: boolean;
}

export interface FinishSessionResult {
  /** false khi phiên không có câu nào được ghi, hoặc đã kết thúc từ trước. */
  logged: boolean;
  answered: number;
  /** Số câu trắc nghiệm trả lời đúng. Thẻ Flashcard không có điểm nên không tính vào đây. */
  correct: number;
}

/** Số thẻ trong bốn nhóm của màn Ôn tập, tính trên mọi bộ người học đang học. */
export interface StudyOverview {
  new: number;
  due: number;
  overdue: number;
  weak: number;
  /** Ngày ôn gần nhất sắp tới. Null nếu chưa học thẻ nào. */
  nextReviewDate: LocalDate | null;
}

/** Đếm đúng/sai của câu trắc nghiệm trong một khoảng ngày (Flashcard không có điểm). */
export interface AccuracyWindow {
  correct: number;
  total: number;
}

/**
 * Ba chỉ số của khối "Chỉ số học tập" ở trang Tổng quan lấy từ dữ liệu thẻ: vốn từ theo
 * trạng thái ghi nhớ, lịch ôn 7 ngày tới, độ chính xác.
 *
 * Chỉ tính trên bộ người học còn ĐỌC ĐƯỢC (`readableSetWhere`) — cùng phạm vi với màn Ôn tập.
 */
export interface StudyInsights {
  memory: {
    /** Thẻ chưa học trong các bộ đã bắt đầu học (cùng định nghĩa nhóm Mới của Ôn tập). */
    new: number;
    learning: number;
    mastered: number;
    weak: number;
  };
  /**
   * 7 ngày tính từ hôm nay. Ô hôm nay GỘP cả thẻ quá hạn — đó là số thẻ thật sự phải ôn
   * hôm nay, khớp với huy hiệu "cần ôn".
   */
  forecast: { date: LocalDate; count: number }[];
  accuracy: {
    /** 7 ngày gần nhất tính cả hôm nay. */
    last7: AccuracyWindow;
    /** 7 ngày liền trước đó — để vẽ mũi tên tăng/giảm. */
    previous7: AccuracyWindow;
    last30: AccuracyWindow;
  };
}

/**
 * Đúng/sai/độ chính xác chỉ tính câu TRẮC NGHIỆM. Thẻ Flashcard do người học tự báo
 * nhớ hay quên nên không có điểm — nó vẫn được đếm trong `answered`/`totalReviews`.
 */
export interface StudyStats {
  learning: {
    sessions: number;
    cardsLearned: number;
    /** Mọi thẻ đã làm trong phiên Học, cả Flashcard lẫn trắc nghiệm. */
    answered: number;
    /** Số câu trắc nghiệm trong phiên Học — mẫu số của `accuracy`. 0 thì chưa có điểm. */
    quizAnswered: number;
    correct: number;
    wrong: number;
    accuracy: number;
    timeMs: number;
  };
  review: {
    totalReviews: number;
    /** Số câu trắc nghiệm trên mọi nguồn — mẫu số của `accuracy`. */
    quizAnswered: number;
    due: number;
    overdue: number;
    weak: number;
    mastered: number;
    learning: number;
    accuracy: number;
    nextReviewDate: LocalDate | null;
  };
}

export interface CardReviewRow {
  id: number;
  setId: number;
  setName: string;
  word: string;
  meaning: string;
  mode: StudyMode;
  isCorrect: boolean;
  intervalBefore: number;
  intervalAfter: number;
  reviewedAt: string;
}

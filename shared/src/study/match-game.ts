/**
 * Trò chơi Nối từ — luật chơi dùng chung cho be / fe / mobile.
 *
 * Người chơi chạm một thẻ TỪ rồi thẻ NGHĨA của nó (thứ tự nào cũng được). Đúng thì cặp
 * thẻ sáng xanh rồi biến mất và được cộng điểm; sai thì nháy đỏ, điểm giữ nguyên. Mỗi
 * lượt có giới hạn thời gian, tạm dừng được.
 *
 * Trò chơi KHÔNG ghi gì cả — không SRS, không `card_reviews`, không `ActivityLog` — cùng
 * lý do với Cram Mode: chơi lại một bộ là cày được XP và chuỗi ngày vô hạn. Vì không có
 * gì để gian lận nên đáp án được gửi xuống client cùng bộ thẻ và chấm ngay ở client.
 * Đặc tả: docs/ke-hoach-hoc-on-flashcard.md, mục "Trò chơi Nối từ".
 */

import { normalizeChoiceText, shuffle } from './multiple-choice.js';

/** Số cặp trên một bàn chơi (12 ô). Dọn sạch bàn thì bàn kế tiếp hiện ra. */
export const MATCH_PAIRS_PER_BOARD = 6;
/** Bộ có ít cặp hợp lệ hơn số này thì không chơi được — ba cặp trở xuống là đoán ra ngay. */
export const MATCH_MIN_PAIRS = 4;
/** Số cặp tối đa một lượt chơi. Bộ lớn hơn thì lấy ngẫu nhiên. */
export const MATCH_DECK_MAX = 60;

/** Các mức giới hạn thời gian người chơi chọn được (giây). */
export const MATCH_DURATIONS = [60, 90, 120, 180] as const;
export type MatchDuration = (typeof MATCH_DURATIONS)[number];
export const MATCH_DURATION_DEFAULT: MatchDuration = 90;

/** Điểm một cặp đúng. */
export const MATCH_BASE_POINTS = 10;
/** Mỗi cặp đúng liên tiếp cộng thêm chừng này, tối đa `MATCH_COMBO_MAX_BONUS`. */
export const MATCH_COMBO_STEP = 5;
export const MATCH_COMBO_MAX_BONUS = 20;

/**
 * Điểm của một cặp đúng. `combo` là số cặp đúng liên tiếp TÍNH CẢ cặp này (bắt đầu từ 1).
 *
 * Nối sai không trừ điểm — chỉ đưa combo về 0, nên cặp đúng kế tiếp lại được điểm gốc.
 */
export function matchPoints(combo: number): number {
  const streak = Math.max(1, Math.floor(combo));
  return MATCH_BASE_POINTS + Math.min((streak - 1) * MATCH_COMBO_STEP, MATCH_COMBO_MAX_BONUS);
}

export interface MatchCard {
  id: number;
  word: string;
  meaning: string;
}

/**
 * Chọn ngẫu nhiên tối đa `max` cặp sao cho không có hai cặp nào trùng TỪ hoặc trùng
 * NGHĨA (so theo `normalizeChoiceText`).
 *
 * Bắt buộc: trò chơi chấm theo id của cặp. Hai thẻ cùng nghĩa "ngân hàng" nằm chung một
 * lượt thì người chơi nối đúng nghĩa với từ kia mà vẫn bị chấm sai — và họ không có cách
 * nào biết ô nào "đúng".
 */
export function pickMatchPairs<T extends MatchCard>(
  cards: readonly T[],
  max: number = MATCH_DECK_MAX,
  random: () => number = Math.random,
): T[] {
  const words = new Set<string>();
  const meanings = new Set<string>();
  const picked: T[] = [];

  for (const card of shuffle(cards, random)) {
    if (picked.length >= max) break;
    const word = normalizeChoiceText(card.word);
    const meaning = normalizeChoiceText(card.meaning);
    if (word === '' || meaning === '' || words.has(word) || meanings.has(meaning)) continue;
    words.add(word);
    meanings.add(meaning);
    picked.push(card);
  }

  return picked;
}

export const MatchSide = {
  WORD: 'WORD',
  MEANING: 'MEANING',
} as const;
export type MatchSide = (typeof MatchSide)[keyof typeof MatchSide];

export interface MatchTile {
  /** Khoá duy nhất trên bàn: `<pairId>:<side>`. */
  key: string;
  pairId: number;
  side: MatchSide;
  text: string;
  /** Chỉ ô TỪ mang phiên âm. */
  phonetic: string | null;
}

/** Hai ô có phải cùng một cặp không. Hai ô cùng phía thì không bao giờ là một cặp. */
export function isMatchingPair(a: Pick<MatchTile, 'pairId' | 'side'>, b: Pick<MatchTile, 'pairId' | 'side'>): boolean {
  return a.side !== b.side && a.pairId === b.pairId;
}

/** Chia bộ cặp thành các bàn, mỗi bàn tối đa `MATCH_PAIRS_PER_BOARD` cặp. */
export function splitMatchBoards<T>(pairs: readonly T[], perBoard: number = MATCH_PAIRS_PER_BOARD): T[][] {
  const boards: T[][] = [];
  for (let i = 0; i < pairs.length; i += perBoard) boards.push(pairs.slice(i, i + perBoard));
  return boards;
}

/** Dựng các ô của một bàn: mỗi cặp hai ô (từ, nghĩa), xáo trộn vị trí. */
export function buildMatchBoard(
  pairs: readonly (MatchCard & { phonetic?: string | null })[],
  random: () => number = Math.random,
): MatchTile[] {
  const tiles: MatchTile[] = pairs.flatMap((pair) => [
    { key: `${pair.id}:${MatchSide.WORD}`, pairId: pair.id, side: MatchSide.WORD, text: pair.word, phonetic: pair.phonetic ?? null },
    { key: `${pair.id}:${MatchSide.MEANING}`, pairId: pair.id, side: MatchSide.MEANING, text: pair.meaning, phonetic: null },
  ]);
  return shuffle(tiles, random);
}

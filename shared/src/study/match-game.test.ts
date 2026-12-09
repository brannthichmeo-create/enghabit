import { describe, expect, it } from 'vitest';
import {
  MATCH_BASE_POINTS,
  MATCH_COMBO_MAX_BONUS,
  MATCH_PAIRS_PER_BOARD,
  MatchSide,
  buildMatchBoard,
  isMatchingPair,
  matchPoints,
  pickMatchPairs,
  splitMatchBoards,
} from './match-game.js';

/** Bộ sinh số giả cố định để kết quả xáo trộn lặp lại được. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe('matchPoints', () => {
  it('cặp đầu tiên được điểm gốc', () => {
    expect(matchPoints(1)).toBe(MATCH_BASE_POINTS);
  });

  it('combo tăng điểm từng bậc nhưng có trần', () => {
    expect(matchPoints(2)).toBeGreaterThan(matchPoints(1));
    expect(matchPoints(100)).toBe(MATCH_BASE_POINTS + MATCH_COMBO_MAX_BONUS);
  });

  it('combo 0 hoặc âm vẫn tính như cặp đầu — không bao giờ ra điểm âm', () => {
    expect(matchPoints(0)).toBe(MATCH_BASE_POINTS);
    expect(matchPoints(-3)).toBe(MATCH_BASE_POINTS);
  });
});

describe('pickMatchPairs', () => {
  it('bỏ cặp trùng nghĩa hoặc trùng từ, không phân biệt hoa thường và khoảng trắng', () => {
    const cards = [
      { id: 1, word: 'bank', meaning: 'ngân hàng' },
      { id: 2, word: 'Bank ', meaning: 'bờ sông' },
      { id: 3, word: 'banking', meaning: 'Ngân  hàng' },
      { id: 4, word: 'river', meaning: 'dòng sông' },
    ];
    const picked = pickMatchPairs(cards, 10, seeded(1));
    const words = picked.map((card) => card.word.trim().toLowerCase());
    const meanings = picked.map((card) => card.meaning.replace(/\s+/g, ' ').toLowerCase());
    expect(new Set(words).size).toBe(picked.length);
    expect(new Set(meanings).size).toBe(picked.length);
    // "river" không trùng gì nên luôn được chọn.
    expect(picked.some((card) => card.id === 4)).toBe(true);
  });

  it('trùng lặp thì giữ được cặp nào hay cặp đó, không bỏ cả hai', () => {
    const cards = [
      { id: 1, word: 'hello', meaning: 'xin chào' },
      { id: 2, word: 'hi', meaning: 'Xin chào' },
    ];
    for (let seed = 1; seed <= 5; seed += 1) {
      expect(pickMatchPairs(cards, 10, seeded(seed))).toHaveLength(1);
    }
  });

  it('không vượt quá số cặp tối đa', () => {
    const cards = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, word: `w${i}`, meaning: `m${i}` }));
    expect(pickMatchPairs(cards, 8, seeded(2))).toHaveLength(8);
  });

  it('bỏ thẻ có từ hoặc nghĩa rỗng', () => {
    const cards = [
      { id: 1, word: '  ', meaning: 'x' },
      { id: 2, word: 'y', meaning: '' },
      { id: 3, word: 'z', meaning: 'zz' },
    ];
    expect(pickMatchPairs(cards).map((card) => card.id)).toEqual([3]);
  });
});

describe('buildMatchBoard', () => {
  it('mỗi cặp đúng hai ô, một ô từ và một ô nghĩa', () => {
    const pairs = [
      { id: 1, word: 'a', meaning: 'A', phonetic: '/a/' },
      { id: 2, word: 'b', meaning: 'B', phonetic: null },
    ];
    const tiles = buildMatchBoard(pairs, seeded(3));
    expect(tiles).toHaveLength(4);
    for (const pair of pairs) {
      const own = tiles.filter((tile) => tile.pairId === pair.id);
      expect(own.map((tile) => tile.side).sort()).toEqual([MatchSide.MEANING, MatchSide.WORD]);
    }
    expect(tiles.find((tile) => tile.key === '1:MEANING')?.phonetic).toBeNull();
    expect(tiles.find((tile) => tile.key === '1:WORD')?.phonetic).toBe('/a/');
  });
});

describe('isMatchingPair', () => {
  it('chỉ đúng khi cùng cặp và khác phía', () => {
    expect(isMatchingPair({ pairId: 1, side: 'WORD' }, { pairId: 1, side: 'MEANING' })).toBe(true);
    expect(isMatchingPair({ pairId: 1, side: 'WORD' }, { pairId: 2, side: 'MEANING' })).toBe(false);
    expect(isMatchingPair({ pairId: 1, side: 'WORD' }, { pairId: 1, side: 'WORD' })).toBe(false);
  });
});

describe('splitMatchBoards', () => {
  it('chia đều theo số cặp mỗi bàn, bàn cuối nhận phần dư', () => {
    const boards = splitMatchBoards(Array.from({ length: 14 }, (_, i) => i));
    expect(boards.map((board) => board.length)).toEqual([MATCH_PAIRS_PER_BOARD, MATCH_PAIRS_PER_BOARD, 2]);
  });
});

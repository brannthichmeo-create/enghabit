import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { ArrowLeftRight, Clock, Flame, Pause, Play, RotateCw, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import {
  buildMatchBoard,
  isMatchingPair,
  matchPoints,
  splitMatchBoards,
  MatchSide,
  accuracyPercent,
  type MatchDeck,
  type MatchPair,
  type MatchTile,
} from '@enghabit/shared';
import { Badge, Button, Card } from '../../../shared/components/ui';
import { useConfirm } from '../../../shared/components/ConfirmDialog';
import { Celebration } from '../../../shared/components/Celebration';
import { ChibiMascot, type MascotMood } from '../../../shared/components/ChibiMascot';
import { useT } from '../../../shared/i18n/language';
import { playMatchSound, readSoundEnabled, writeSoundEnabled, type MatchSound } from '../match-game.sound';

/**
 * Một lượt Nối từ: bàn 12 ô (6 cặp), dọn sạch bàn thì bàn kế tiếp hiện ra, hết giờ
 * hoặc hết cặp thì kết thúc.
 *
 * Luật điểm và cách chia bàn nằm ở `shared/study/match-game.ts`. Toàn bộ trạng thái lượt
 * chơi chỉ ở component này — trò chơi không ghi gì lên server (xem `getMatchDeck`), nên
 * thoát ra là lượt chơi mất hẳn, và đó là đúng thiết kế.
 *
 * Chỉ một người chơi: không có chế độ đối kháng hay chơi chung bàn.
 */

/** Ô sáng xanh bao lâu rồi mới biến mất — đủ để mắt kịp thấy cặp vừa nối. */
const VANISH_DELAY_MS = 420;
/** Ô nháy đỏ bao lâu. */
const WRONG_FLASH_MS = 550;
/** Dọn sạch bàn → bàn mới. Đồng hồ đứng yên trong khoảng này: chờ hiệu ứng không phải lỗi của người chơi. */
const NEXT_BOARD_DELAY_MS = 750;
/** Còn chừng này giây thì đồng hồ chuyển đỏ. */
const LOW_TIME_MS = 10_000;
const TICK_MS = 100;

type TileStatus = 'idle' | 'matched' | 'gone';
type GameStatus = 'playing' | 'paused' | 'over';
type EndReason = 'time' | 'cleared';

interface Geometry {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

type GameEvent =
  | { id: number; kind: 'match'; keys: [string, string]; points: number; link: Geometry | null }
  | { id: number; kind: 'miss' }
  | { id: number; kind: 'board' }
  | { id: number; kind: 'pause' }
  | { id: number; kind: 'resume' }
  | { id: number; kind: 'end' };

interface GameState {
  boards: MatchPair[][];
  boardIndex: number;
  tiles: MatchTile[];
  tileStatus: Record<string, TileStatus>;
  selected: string | null;
  /** Hai ô đang nháy đỏ. */
  wrong: string[];
  game: GameStatus;
  endReason: EndReason | null;
  remainingMs: number;
  /** Bàn vừa dọn sạch, đang chờ bàn mới — đồng hồ dừng. */
  boardCleared: boolean;
  score: number;
  combo: number;
  bestCombo: number;
  matched: number;
  mistakes: number;
  event: GameEvent | null;
  seq: number;
}

type Action =
  | { type: 'tick'; ms: number }
  | { type: 'pick'; key: string; link: Geometry | null }
  | { type: 'clearWrong'; keys: string[] }
  | { type: 'vanish'; keys: string[] }
  | { type: 'nextBoard' }
  | { type: 'pause' }
  | { type: 'resume' };

function freshBoard(pairs: MatchPair[]): Pick<GameState, 'tiles' | 'tileStatus'> {
  const tiles = buildMatchBoard(pairs);
  return { tiles, tileStatus: Object.fromEntries(tiles.map((tile) => [tile.key, 'idle' as TileStatus])) };
}

function initGame({ deck, durationMs }: { deck: MatchDeck; durationMs: number }): GameState {
  const boards = splitMatchBoards(deck.pairs);
  return {
    boards,
    boardIndex: 0,
    ...freshBoard(boards[0] ?? []),
    selected: null,
    wrong: [],
    game: 'playing',
    endReason: null,
    remainingMs: durationMs,
    boardCleared: false,
    score: 0,
    combo: 0,
    bestCombo: 0,
    matched: 0,
    mistakes: 0,
    event: null,
    seq: 0,
  };
}

/** `Omit` thường gộp các nhánh của union lại; bản này giữ từng loại sự kiện riêng. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type EventInput = DistributiveOmit<GameEvent, 'id'>;

function withEvent(state: GameState, event: EventInput): Pick<GameState, 'event' | 'seq'> {
  const id = state.seq + 1;
  return { seq: id, event: { ...event, id } as GameEvent };
}

function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'tick': {
      if (state.game !== 'playing' || state.boardCleared) return state;
      const remainingMs = state.remainingMs - action.ms;
      if (remainingMs > 0) return { ...state, remainingMs };
      return {
        ...state,
        remainingMs: 0,
        game: 'over',
        endReason: 'time',
        selected: null,
        ...withEvent(state, { kind: 'end' }),
      };
    }

    case 'pick': {
      if (state.game !== 'playing' || state.boardCleared) return state;
      if (state.tileStatus[action.key] !== 'idle') return state;

      // Ô vừa chạm thôi nháy đỏ để hiện trạng thái "đang chọn"; ô kia nháy cho hết nhịp.
      const wrong = state.wrong.filter((key) => key !== action.key);

      // Chưa chọn gì, hoặc chọn lại đúng ô đó (bỏ chọn).
      if (state.selected === null) return { ...state, selected: action.key, wrong };
      if (state.selected === action.key) return { ...state, selected: null };

      const first = state.tiles.find((tile) => tile.key === state.selected);
      const second = state.tiles.find((tile) => tile.key === action.key);
      if (!first || !second) return state;

      // Hai ô cùng phía (hai từ, hoặc hai nghĩa) thì chỉ là đổi ý — chuyển lựa chọn, không tính sai.
      if (first.side === second.side) return { ...state, selected: action.key, wrong };

      if (isMatchingPair(first, second)) {
        const combo = state.combo + 1;
        const points = matchPoints(combo);
        const tileStatus: Record<string, TileStatus> = { ...state.tileStatus, [first.key]: 'matched', [second.key]: 'matched' };
        return {
          ...state,
          tileStatus,
          selected: null,
          wrong: [],
          score: state.score + points,
          combo,
          bestCombo: Math.max(state.bestCombo, combo),
          matched: state.matched + 1,
          boardCleared: state.tiles.every((tile) => tileStatus[tile.key] !== 'idle'),
          ...withEvent(state, { kind: 'match', keys: [first.key, second.key], points, link: action.link }),
        };
      }

      // Nối sai: điểm giữ nguyên, chỉ mất chuỗi đúng liên tiếp.
      return {
        ...state,
        selected: null,
        wrong: [first.key, second.key],
        combo: 0,
        mistakes: state.mistakes + 1,
        ...withEvent(state, { kind: 'miss' }),
      };
    }

    case 'clearWrong': {
      // Chỉ gỡ các ô của lần sai đó — ô của lần sai mới hơn vẫn nháy cho đủ nhịp.
      const wrong = state.wrong.filter((key) => !action.keys.includes(key));
      return wrong.length === state.wrong.length ? state : { ...state, wrong };
    }

    case 'vanish': {
      const tileStatus = { ...state.tileStatus };
      for (const key of action.keys) if (tileStatus[key] === 'matched') tileStatus[key] = 'gone';
      return { ...state, tileStatus };
    }

    case 'nextBoard': {
      if (!state.boardCleared || state.game === 'over') return state;
      const boardIndex = state.boardIndex + 1;
      const pairs = state.boards[boardIndex];
      if (!pairs) {
        return { ...state, game: 'over', endReason: 'cleared', boardCleared: false, ...withEvent(state, { kind: 'end' }) };
      }
      return {
        ...state,
        boardIndex,
        ...freshBoard(pairs),
        selected: null,
        wrong: [],
        boardCleared: false,
        ...withEvent(state, { kind: 'board' }),
      };
    }

    case 'pause':
      return state.game === 'playing' ? { ...state, game: 'paused', ...withEvent(state, { kind: 'pause' }) } : state;

    case 'resume':
      return state.game === 'paused' ? { ...state, game: 'playing', ...withEvent(state, { kind: 'resume' }) } : state;
  }
}

/** Hẹn giờ chỉ huỷ khi rời màn — huỷ theo từng lần render thì hai cặp nối liền nhau làm cặp đầu kẹt lại. */
function useTimers(): (fn: () => void, ms: number) => void {
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const active = timers.current;
    return () => {
      active.forEach((id) => window.clearTimeout(id));
      active.clear();
    };
  }, []);
  return useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  }, []);
}

const SOUND_OF: Partial<Record<GameEvent['kind'], MatchSound>> = {
  match: 'match',
  miss: 'miss',
  board: 'board',
  end: 'end',
};

export function MatchGame({
  deck,
  durationSec,
  onRestart,
  onChangeSet,
  onExit,
}: {
  deck: MatchDeck;
  durationSec: number;
  onRestart: () => void;
  onChangeSet: () => void;
  onExit: () => void;
}): JSX.Element {
  const t = useT();
  const confirm = useConfirm();
  const [state, dispatch] = useReducer(reducer, { deck, durationMs: durationSec * 1000 }, initGame);
  const [soundOn, setSoundOn] = useState(readSoundEnabled);
  const schedule = useTimers();
  const boardRef = useRef<HTMLDivElement>(null);
  const tileRefs = useRef(new Map<string, HTMLButtonElement>());
  /** Đang hỏi "Thoát trò chơi?" — phím P không được tự tiếp tục đồng hồ sau lưng hộp thoại. */
  const confirming = useRef(false);

  const running = state.game === 'playing' && !state.boardCleared;

  // Đồng hồ: đo khoảng thời gian thật giữa hai nhịp, không cộng dồn TICK_MS — tab bị
  // trình duyệt làm chậm thì đồng hồ vẫn đúng.
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      dispatch({ type: 'tick', ms: now - last });
      last = now;
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [running]);

  // Phản ứng theo sự kiện: ô biến mất, ô hết nháy đỏ, âm thanh.
  useEffect(() => {
    const event = state.event;
    if (!event) return;
    if (event.kind === 'match') {
      const keys = event.keys;
      schedule(() => dispatch({ type: 'vanish', keys }), VANISH_DELAY_MS);
    }
    const sound = SOUND_OF[event.kind];
    if (sound && soundOn) playMatchSound(sound);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy một lần cho mỗi sự kiện
  }, [state.event]);

  useEffect(() => {
    if (state.wrong.length === 0) return;
    const keys = state.wrong;
    schedule(() => dispatch({ type: 'clearWrong', keys }), WRONG_FLASH_MS);
  }, [state.wrong, schedule]);

  useEffect(() => {
    if (state.boardCleared) schedule(() => dispatch({ type: 'nextBoard' }), NEXT_BOARD_DELAY_MS);
  }, [state.boardCleared, state.boardIndex, schedule]);

  // Rời tab thì tự tạm dừng: đồng hồ không được chạy khi người chơi không nhìn thấy bàn.
  useEffect(() => {
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') dispatch({ type: 'pause' });
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Phím P: tạm dừng / tiếp tục.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if ((event.key !== 'p' && event.key !== 'P') || confirming.current) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      dispatch({ type: state.game === 'paused' ? 'resume' : 'pause' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.game]);

  const centerOf = (key: string): { x: number; y: number } | null => {
    const tile = tileRefs.current.get(key);
    const board = boardRef.current;
    if (!tile || !board) return null;
    const a = tile.getBoundingClientRect();
    const b = board.getBoundingClientRect();
    return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2 };
  };

  const pick = (key: string): void => {
    const from = state.selected ? centerOf(state.selected) : null;
    const to = centerOf(key);
    const link = from && to ? { x1: from.x, y1: from.y, x2: to.x, y2: to.y } : null;
    dispatch({ type: 'pick', key, link });
  };

  const toggleSound = (): void => {
    const next = !soundOn;
    setSoundOn(next);
    writeSoundEnabled(next);
    if (next) playMatchSound('match');
  };

  const exit = async (): Promise<void> => {
    if (state.game === 'over' || state.matched === 0) {
      onExit();
      return;
    }
    const wasPlaying = state.game === 'playing';
    dispatch({ type: 'pause' });
    confirming.current = true;
    const ok = await confirm({
      title: t('Thoát trò chơi?'),
      message: t('Lượt chơi này sẽ không được lưu lại.'),
      confirmLabel: t('Thoát'),
      cancelLabel: t('Chơi tiếp'),
    });
    confirming.current = false;
    if (ok) onExit();
    else if (wasPlaying) dispatch({ type: 'resume' });
  };

  const totalPairs = deck.pairs.length;

  if (state.game === 'over') {
    return (
      <MatchResult
        endReason={state.endReason ?? 'time'}
        score={state.score}
        matched={state.matched}
        totalPairs={totalPairs}
        mistakes={state.mistakes}
        bestCombo={state.bestCombo}
        onRestart={onRestart}
        onChangeSet={onChangeSet}
        onExit={onExit}
      />
    );
  }

  const seconds = Math.ceil(state.remainingMs / 1000);
  const low = state.remainingMs <= LOW_TIME_MS;
  const paused = state.game === 'paused';
  const matchedNow = state.tiles.some((tile) => state.tileStatus[tile.key] === 'matched');
  /*
    Linh vật nói đúng sự thật của khoảnh khắc đó: vui khi vừa nối đúng, cổ vũ khi vừa sai,
    suy nghĩ khi tạm dừng. Không bao giờ ăn mừng giữa lượt.
  */
  const mood: MascotMood = paused ? 'thinking' : state.wrong.length > 0 ? 'encouraging' : matchedNow ? 'happy' : 'learning';
  const lastMatch = state.event?.kind === 'match' ? state.event : null;

  return (
    <div className="mx-auto max-w-5xl">
      <Card className="!p-3 sm:!p-4">
        {/* Thanh điều khiển */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button variant="ghost" size="sm" icon={X} onClick={() => void exit()} aria-label={t('Thoát trò chơi')} />
          <ChibiMascot mood={mood} size="xs" />

          <div className="flex min-w-[140px] flex-1 items-center gap-2" role="timer" aria-label={t('Còn {s} giây', { s: seconds })}>
            <Clock className={`h-4 w-4 shrink-0 ${low ? 'text-danger' : 'text-content-muted'}`} aria-hidden />
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-sunken">
              <div
                className={`h-full rounded-full transition-[width] duration-100 ease-linear ${low ? 'bg-danger' : 'bg-brand'}`}
                style={{ width: `${(state.remainingMs / (durationSec * 1000)) * 100}%` }}
              />
            </div>
            <span className={`w-10 shrink-0 text-right text-sm font-semibold tabular-nums ${low ? 'text-danger' : 'text-content'}`}>
              {seconds}s
            </span>
          </div>

          <span className="flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-sm font-semibold tabular-nums text-content" aria-label={t('Điểm')}>
            <Trophy className="h-4 w-4 text-accent-ink" aria-hidden />
            {state.score}
          </span>
          {state.combo >= 2 && (
            <Badge tone="amber" icon={Flame}>
              {t('Chuỗi ×{n}', { n: state.combo })}
            </Badge>
          )}
          <span className="text-xs tabular-nums text-content-muted">
            {t('{done}/{total} cặp', { done: state.matched, total: totalPairs })}
          </span>

          <div className="ml-auto flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              icon={soundOn ? Volume2 : VolumeX}
              onClick={toggleSound}
              aria-pressed={soundOn}
              aria-label={soundOn ? t('Tắt âm thanh') : t('Bật âm thanh')}
            />
            <Button
              variant={paused ? 'primary' : 'ghost'}
              size="sm"
              icon={paused ? Play : Pause}
              onClick={() => dispatch({ type: paused ? 'resume' : 'pause' })}
              aria-label={paused ? t('Tiếp tục') : t('Tạm dừng')}
              title={t('Phím tắt: P')}
            />
          </div>
        </div>

        {paused && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-sunken px-3 py-2">
            <p className="text-sm text-content-soft">
              {t('Đã tạm dừng — đồng hồ đứng yên. Cứ thong thả suy nghĩ rồi bấm Tiếp tục.')}
            </p>
            <Button size="sm" icon={Play} onClick={() => dispatch({ type: 'resume' })}>
              {t('Tiếp tục')}
            </Button>
          </div>
        )}

        {/* Bàn chơi */}
        <div ref={boardRef} className="relative mt-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
            {state.tiles.map((tile) => (
              <Tile
                key={`${state.boardIndex}:${tile.key}`}
                tile={tile}
                status={state.tileStatus[tile.key] ?? 'idle'}
                selected={state.selected === tile.key}
                wrong={state.wrong.includes(tile.key)}
                disabled={paused}
                sideLabel={tile.side === MatchSide.WORD ? t('Từ') : t('Nghĩa')}
                onPick={() => pick(tile.key)}
                buttonRef={(element) => {
                  if (element) tileRefs.current.set(tile.key, element);
                  else tileRefs.current.delete(tile.key);
                }}
              />
            ))}
          </div>

          {lastMatch?.link && (
            <div key={lastMatch.id} className="pointer-events-none absolute inset-0" aria-hidden>
              <svg className="h-full w-full overflow-visible">
                <path
                  className="match-link stroke-success"
                  d={`M ${lastMatch.link.x1} ${lastMatch.link.y1} L ${lastMatch.link.x2} ${lastMatch.link.y2}`}
                  pathLength={1}
                  strokeWidth={4}
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>
              <span
                className="match-points absolute rounded-full bg-success px-2 py-0.5 text-sm font-bold tabular-nums text-on-fill"
                style={{
                  left: (lastMatch.link.x1 + lastMatch.link.x2) / 2,
                  top: (lastMatch.link.y1 + lastMatch.link.y2) / 2,
                }}
              >
                +{lastMatch.points}
              </span>
            </div>
          )}
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          {state.event?.kind === 'match'
            ? t('Đúng! +{n} điểm', { n: state.event.points })
            : state.event?.kind === 'miss'
              ? t('Chưa đúng, thử cặp khác')
              : state.event?.kind === 'board'
                ? t('Bàn mới')
                : state.event?.kind === 'pause'
                  ? t('Đã tạm dừng')
                  : ''}
        </p>
      </Card>

      <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-on-page-muted">
        <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden />
        {t('Chạm một từ rồi chạm nghĩa của nó. Trò chơi không ảnh hưởng lịch ôn và chuỗi ngày học.')}
      </p>
    </div>
  );
}

function Tile({
  tile,
  status,
  selected,
  wrong,
  disabled,
  sideLabel,
  onPick,
  buttonRef,
}: {
  tile: MatchTile;
  status: TileStatus;
  selected: boolean;
  wrong: boolean;
  disabled: boolean;
  sideLabel: string;
  onPick: () => void;
  buttonRef: (element: HTMLButtonElement | null) => void;
}): JSX.Element {
  const isWord = tile.side === MatchSide.WORD;
  /*
    Ô từ và ô nghĩa khác nhau ở NỀN và ở nhãn góc, không chỉ ở màu. Đúng/sai cũng vậy:
    đúng thì nảy lên rồi biến mất, sai thì lắc ngang — người không phân biệt được xanh/đỏ
    vẫn đọc ra kết quả.
  */
  const tone =
    status === 'matched'
      ? 'animate-pop border-success bg-success-soft text-success'
      : wrong
        ? 'animate-shake border-danger bg-danger-soft text-danger'
        : selected
          ? 'border-brand bg-brand-soft text-brand-strong ring-2 ring-brand/30'
          : `${isWord ? 'bg-surface' : 'bg-sunken'} border-line text-content hover:border-line-strong`;
  const gone = status === 'gone';
  const long = tile.text.length > 40;

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onPick}
      disabled={disabled || status !== 'idle'}
      aria-pressed={selected}
      aria-hidden={gone || undefined}
      tabIndex={gone ? -1 : undefined}
      aria-label={`${sideLabel}: ${tile.text}`}
      className={`ui-press relative flex min-h-[84px] flex-col items-center justify-center rounded-xl border-2 px-3 pb-3 pt-5 text-center transition-[opacity,transform,background-color,border-color] duration-300 disabled:cursor-default sm:min-h-[100px] ${tone} ${
        gone ? 'pointer-events-none scale-90 opacity-0' : ''
      } ${disabled && !gone ? 'cursor-not-allowed' : ''}`}
    >
      <span className="absolute left-2.5 top-1.5 text-[10px] font-semibold uppercase tracking-wider opacity-70" aria-hidden>
        {sideLabel}
      </span>
      {isWord && tile.phonetic && <span className="text-xs opacity-75">{tile.phonetic}</span>}
      <span
        className={`[overflow-wrap:anywhere] ${isWord ? 'text-lg font-bold' : long ? 'text-xs font-medium' : 'text-sm font-semibold'}`}
      >
        {tile.text}
      </span>
    </button>
  );
}

function MatchResult({
  endReason,
  score,
  matched,
  totalPairs,
  mistakes,
  bestCombo,
  onRestart,
  onChangeSet,
  onExit,
}: {
  endReason: EndReason;
  score: number;
  matched: number;
  totalPairs: number;
  mistakes: number;
  bestCombo: number;
  onRestart: () => void;
  onChangeSet: () => void;
  onExit: () => void;
}): JSX.Element {
  const t = useT();
  const accuracy = accuracyPercent(matched, matched + mistakes);
  const cleared = endReason === 'cleared';
  /*
    Biểu cảm theo kết quả THẬT: dọn sạch với ít lần sai mới ăn mừng. Hết giờ mà nối được
    kha khá thì vui, còn lại thì cổ vũ — khen cả khi không nối được cặp nào là lời khen rỗng.
  */
  const mood: MascotMood =
    cleared && accuracy >= 80 ? 'celebrating' : matched > 0 && accuracy >= 60 ? 'happy' : 'encouraging';

  return (
    <div className="mx-auto max-w-2xl">
      <Card className="text-center">
        <Celebration mood={mood} title={cleared ? t('Dọn sạch bàn!') : t('Hết giờ!')}>
          <p className="mx-auto mt-1 max-w-sm text-sm text-content-muted">
            {cleared
              ? t('Bạn đã nối hết các cặp trong bộ thẻ.')
              : t('Bạn nối được {n} trên {total} cặp.', { n: matched, total: totalPairs })}
          </p>
        </Celebration>

        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <ResultStat label={t('Điểm')} value={String(score)} />
          <ResultStat label={t('Cặp đúng')} value={String(matched)} />
          <ResultStat label={t('Lần nối sai')} value={String(mistakes)} />
          <ResultStat label={t('Chuỗi dài nhất')} value={String(bestCombo)} />
        </dl>
        <p className="mt-3 text-xs text-content-muted">
          {t('Độ chính xác: {n}%', { n: accuracy })} · {t('Không ảnh hưởng lịch ôn và chuỗi ngày học.')}
        </p>

        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button icon={RotateCw} onClick={onRestart}>
            {t('Chơi lại')}
          </Button>
          <Button variant="secondary" onClick={onChangeSet}>
            {t('Chọn bộ khác')}
          </Button>
          <Button variant="ghost" onClick={onExit}>
            {t('Thoát')}
          </Button>
        </div>
      </Card>
    </div>
  );
}

function ResultStat({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="rounded-lg bg-sunken px-3 py-2">
      <dt className="text-xs text-content-muted">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums text-content">{value}</dd>
    </div>
  );
}

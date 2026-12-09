/**
 * Âm thanh của trò chơi Nối từ — tự sinh bằng Web Audio, không tải tệp âm thanh nào.
 *
 * Cùng lý do với ảnh linh vật tự vẽ: đồ án có thể công bố, tệp âm thanh không rõ giấy
 * phép là rủi ro thật. Mặc định TẮT — một ứng dụng học hay được mở ở nơi công cộng.
 */

const STORAGE_KEY = 'enghabit-match-sound';

export type MatchSound = 'match' | 'miss' | 'board' | 'end';

/** Mỗi âm là vài nốt ngắn: [tần số Hz, độ dài giây]. */
const NOTES: Record<MatchSound, [number, number][]> = {
  match: [
    [660, 0.07],
    [990, 0.11],
  ],
  miss: [[196, 0.18]],
  board: [
    [523, 0.08],
    [659, 0.08],
    [784, 0.14],
  ],
  end: [
    [784, 0.12],
    [659, 0.12],
    [523, 0.22],
  ],
};

let context: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') return null;
  context ??= new window.AudioContext();
  return context;
}

export function playMatchSound(sound: MatchSound): void {
  const ctx = audioContext();
  if (!ctx) return;
  // Trình duyệt treo AudioContext tới khi có thao tác của người dùng; lần chạm đầu đánh thức nó.
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);

  let at = ctx.currentTime;
  for (const [frequency, duration] of NOTES[sound]) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = sound === 'miss' ? 'triangle' : 'sine';
    oscillator.frequency.value = frequency;
    // Vào và ra nhanh nhưng không tức thì — cắt ngang sóng âm nghe ra tiếng "tách".
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.12, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(at);
    oscillator.stop(at + duration + 0.02);
    at += duration;
  }
}

export function readSoundEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function writeSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Trình duyệt chặn localStorage (chế độ riêng tư): chỉ mất phần nhớ lựa chọn, không sao.
  }
}

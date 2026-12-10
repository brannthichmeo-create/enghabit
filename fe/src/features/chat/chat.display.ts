import type { ChatMessage } from '@enghabit/shared';

/**
 * Cách xếp tin trên màn hình — hàm thuần, tách khỏi component để test được.
 */

/** Hai tin cùng người gửi cách nhau dưới mốc này thì dính vào một cụm bong bóng. */
export const GROUP_GAP_MS = 5 * 60 * 1000;
/** Cách nhau từ mốc này trở lên thì chèn một dòng thời gian ở giữa. */
export const DIVIDER_GAP_MS = 30 * 60 * 1000;

export interface MessageLayout {
  message: ChatMessage;
  /** Chèn dòng thời gian TRƯỚC tin này. */
  divider: boolean;
  /** Tin đầu / cuối của một cụm cùng người gửi — quyết định bo góc và chỗ đặt avatar. */
  first: boolean;
  last: boolean;
}

export function layoutMessages(messages: ChatMessage[]): MessageLayout[] {
  return messages.map((message, index) => {
    const previous = messages[index - 1];
    const next = messages[index + 1];
    const divider =
      !previous || gap(previous, message) >= DIVIDER_GAP_MS || !sameDay(previous, message);
    const joinsPrevious = Boolean(previous) && !divider && sameCluster(previous!, message);
    const nextDivider = next
      ? gap(message, next) >= DIVIDER_GAP_MS || !sameDay(message, next)
      : true;
    const joinsNext = Boolean(next) && !nextDivider && sameCluster(message, next!);
    return { message, divider, first: !joinsPrevious, last: !joinsNext };
  });
}

/**
 * Giờ ngắn cho hộp thư: hôm nay thì "14:05", trong tuần thì thứ, xa hơn thì ngày/tháng.
 */
export function shortTime(iso: string, locale: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (isSameLocalDay(date, now)) {
    return date.toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
  }
  if (now.getTime() - date.getTime() < 6 * 24 * 60 * 60 * 1000) {
    return date.toLocaleDateString(locale, { weekday: 'short' });
  }
  return date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });
}

/** Dòng thời gian giữa khung chat: hôm nay chỉ giờ, ngày khác thì kèm ngày. */
export function dividerTime(iso: string, locale: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  if (isSameLocalDay(date, now)) return time;
  const day = date.toLocaleDateString(locale, {
    day: '2-digit',
    month: '2-digit',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  });
  return `${day}, ${time}`;
}

function gap(a: ChatMessage, b: ChatMessage): number {
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}

function sameCluster(a: ChatMessage, b: ChatMessage): boolean {
  return a.senderId === b.senderId && gap(a, b) < GROUP_GAP_MS;
}

function sameDay(a: ChatMessage, b: ChatMessage): boolean {
  return isSameLocalDay(new Date(a.createdAt), new Date(b.createdAt));
}

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

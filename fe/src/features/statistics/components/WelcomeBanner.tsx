import type { StreakSummary } from '@enghabit/shared';
import { useT, type TranslateFn } from '../../../shared/i18n/language';

/**
 * Băng chào đầu trang Tổng quan: lời chào theo giờ, một câu nhắc theo tình trạng chuỗi
 * ngày, và hình chú mèo xanh thò đầu ở mép dưới băng (ảnh tĩnh `cat-peek.png`, trang trí).
 *
 * Câu nhắc KHÔNG chọn ngẫu nhiên — mỗi câu nói một điều thật về người học:
 *   - chưa từng học ngày nào        → chào mừng (vẫy tay)
 *   - hôm nay đã được tính          → vui vẻ; khuya rồi thì đi ngủ
 *   - hôm nay chưa được tính        → cổ vũ (cầm loa)
 *   - chưa tải được chuỗi ngày      → chào mừng, và câu nhắc chung chung — không nói
 *     "bạn đã học" hay "bạn chưa học" khi hệ thống chưa biết.
 *
 * Giờ tính theo múi giờ của tài khoản, cùng quy ước "một ngày học" với chuỗi ngày.
 */
export function WelcomeBanner({
  name,
  timezone,
  streak,
}: {
  name: string;
  timezone: string;
  streak?: StreakSummary;
}): JSX.Element {
  const t = useT();
  const hour = localHour(timezone);
  const message = messageFor(streak, hour, t);

  return (
    <section className="welcome-banner relative overflow-hidden rounded-2xl border border-line px-5 py-5 shadow-card sm:px-6">
      {/* Hai đốm màu trang trí — nằm sau chữ, không mang thông tin */}
      <span className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-blush/40 blur-2xl" aria-hidden />
      <span className="pointer-events-none absolute -bottom-16 left-1/3 h-36 w-36 rounded-full bg-sky/40 blur-2xl" aria-hidden />

      <div className="relative flex items-center gap-4 pr-28 sm:pr-36">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-brand-strong">{t(greetingFor(hour))}</p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-content">{t('Xin chào, {name}', { name })}</h1>
          <p className="mt-1.5 max-w-md text-sm text-content-soft">{message}</p>
        </div>
      </div>
      {/* Mèo thò đầu từ mép dưới: ảnh đã cắt phẳng ở đáy nên dán sát mép là liền khối */}
      <img
        src="/cat-peek.png"
        alt=""
        aria-hidden
        draggable={false}
        className="pointer-events-none absolute bottom-0 right-4 h-20 w-auto select-none sm:right-6 sm:h-24"
      />
    </section>
  );
}

function localHour(timezone: string): number {
  try {
    const value = new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: timezone }).format(
      new Date(),
    );
    return Number(value) % 24;
  } catch {
    // Múi giờ lạ trong dữ liệu cũ — dùng giờ của máy thay vì làm hỏng cả trang
    return new Date().getHours();
  }
}

function greetingFor(hour: number): string {
  if (hour >= 5 && hour < 11) return 'Chào buổi sáng';
  if (hour >= 11 && hour < 18) return 'Chào buổi chiều';
  if (hour >= 18 && hour < 23) return 'Chào buổi tối';
  return 'Khuya rồi đó';
}

function messageFor(streak: StreakSummary | undefined, hour: number, t: TranslateFn): string {
  if (!streak) return t('Cùng xem tiến độ học tập của bạn hôm nay');

  if (streak.longestStreak === 0 && !streak.isAlive) {
    return t('Bắt đầu bài học đầu tiên nhé — mỗi ngày một chút là đủ.');
  }

  if (streak.isAlive) {
    const lateNight = hour >= 23 || hour < 5;
    return lateNight
      ? t('Hôm nay bạn học xong rồi. Nghỉ ngơi thôi, mai mình học tiếp!')
      : t('Tuyệt lắm! Chuỗi {n} ngày của bạn đã được giữ cho hôm nay.', { n: streak.currentStreak });
  }

  return t('Học một bài hôm nay để giữ chuỗi ngày học nhé. Mình cổ vũ bạn!');
}

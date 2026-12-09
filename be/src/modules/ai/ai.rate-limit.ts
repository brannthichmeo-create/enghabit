import { TooManyRequestsError } from '../../common/errors/app-error.js';

/**
 * Giới hạn tần suất hỏi trợ lý, theo từng người.
 *
 * Mỗi câu hỏi tốn vài giây GPU/CPU (mô hình tại chỗ) hoặc tiền thật (API trả phí) — một
 * người bấm liên tục là cả hệ thống chờ. Ba lớp chặn:
 *   - mỗi người chỉ MỘT câu đang chạy (câu sau phải chờ câu trước xong hoặc huỷ);
 *   - trần mỗi phút;
 *   - trần mỗi ngày.
 *
 * Đếm trong bộ nhớ tiến trình: đủ cho một instance (gói free của Render). Chạy nhiều
 * instance thì mỗi instance đếm riêng — trần thật thành N lần, chấp nhận được ở quy mô này.
 */
export class AiRateLimiter {
  private readonly inFlight = new Set<number>();
  private readonly minute = new Map<number, number[]>();
  private readonly day = new Map<number, { key: string; count: number }>();

  constructor(
    private readonly perMinute: number,
    private readonly perDay: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Giữ chỗ cho một câu hỏi. Trả hàm nhả chỗ — BẮT BUỘC gọi trong `finally`. */
  acquire(userId: number): () => void {
    if (this.inFlight.has(userId)) {
      throw new TooManyRequestsError('Trợ lý đang trả lời câu trước của bạn — chờ xong hoặc bấm Dừng rồi hỏi tiếp');
    }

    const now = this.now();
    const recent = (this.minute.get(userId) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= this.perMinute) {
      const waitSeconds = Math.ceil((60_000 - (now - (recent[0] ?? now))) / 1000);
      throw new TooManyRequestsError(`Bạn hỏi hơi nhanh — thử lại sau ${waitSeconds} giây nhé`);
    }

    const dayKey = new Date(now).toISOString().slice(0, 10);
    const daily = this.day.get(userId);
    const used = daily?.key === dayKey ? daily.count : 0;
    if (used >= this.perDay) {
      throw new TooManyRequestsError(`Hôm nay bạn đã hỏi đủ ${this.perDay} câu — mai trợ lý lại sẵn sàng`);
    }

    recent.push(now);
    this.minute.set(userId, recent);
    this.day.set(userId, { key: dayKey, count: used + 1 });
    this.inFlight.add(userId);

    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.inFlight.delete(userId);
    };
  }
}

import type { LiveEventOf } from '@livearena/shared';
import type { GiftUpdate } from './normalize';

type GiftEvent = LiveEventOf<'gift'>;

/**
 * Gộp combo quà: với quà streakable, TikTok gửi nhiều cập nhật (repeatEnd = 0) rồi một cập nhật kết thúc
 * (repeatEnd = 1) mang repeatCount cuối cùng. Chỉ phát MỘT event khi combo kết thúc.
 * Nếu không nhận được tin kết thúc trong timeoutMs thì tự phát với count cuối cùng đã biết,
 * và bỏ qua tin kết thúc đến muộn.
 */
export class GiftStreakTracker {
  private readonly pending = new Map<string, { event: GiftEvent; timer: ReturnType<typeof setTimeout> }>();
  private readonly finished = new Map<string, number>();

  constructor(
    private readonly emit: (e: GiftEvent) => void,
    private readonly timeoutMs = 10_000,
    private readonly now: () => number = Date.now,
  ) {}

  push(u: GiftUpdate): void {
    if (!u.streakable) {
      this.emit(u.event);
      return;
    }
    this.pruneFinished();
    if (this.finished.has(u.streakKey)) return; // tin đến muộn sau khi đã tự phát
    const cur = this.pending.get(u.streakKey);
    if (cur) clearTimeout(cur.timer);
    if (u.ended) {
      this.pending.delete(u.streakKey);
      this.finished.set(u.streakKey, this.now());
      this.emit(u.event);
      return;
    }
    // Giữ bản có count lớn nhất (tin có thể tới lệch thứ tự).
    const event = cur && cur.event.count > u.event.count ? cur.event : u.event;
    const timer = setTimeout(() => this.flush(u.streakKey), this.timeoutMs);
    this.pending.set(u.streakKey, { event, timer });
  }

  private flush(key: string): void {
    const cur = this.pending.get(key);
    if (!cur) return;
    clearTimeout(cur.timer);
    this.pending.delete(key);
    this.finished.set(key, this.now());
    this.emit(cur.event);
  }

  /** Phát hết combo đang dở (khi ngắt kết nối / hết live). */
  flushAll(): void {
    for (const key of [...this.pending.keys()]) this.flush(key);
  }

  private pruneFinished(): void {
    const cutoff = this.now() - 60_000;
    for (const [k, t] of this.finished) if (t < cutoff) this.finished.delete(k);
  }
}

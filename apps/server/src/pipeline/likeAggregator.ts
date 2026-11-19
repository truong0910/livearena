import type { LiveEventOf } from '@livearena/shared';

type LikeEvent = LiveEventOf<'like'>;

/**
 * Gộp like theo user trong một cửa sổ (mặc định 1 giây): like đầu tiên mở cửa sổ,
 * hết cửa sổ thì phát một event với tổng count.
 */
export class LikeAggregator {
  private readonly pending = new Map<string, { event: LikeEvent; timer: ReturnType<typeof setTimeout> }>();

  constructor(
    private readonly emit: (e: LikeEvent) => void,
    private readonly windowMs = 1_000,
  ) {}

  push(e: LikeEvent): void {
    const key = `${e.source}:${e.user.id}`;
    const cur = this.pending.get(key);
    if (cur) {
      cur.event = {
        ...cur.event,
        user: e.user,
        count: cur.event.count + e.count,
        ...(e.totalLikes !== undefined ? { totalLikes: e.totalLikes } : {}),
      };
      return;
    }
    const timer = setTimeout(() => this.flush(key), this.windowMs);
    this.pending.set(key, { event: e, timer });
  }

  private flush(key: string): void {
    const cur = this.pending.get(key);
    if (!cur) return;
    clearTimeout(cur.timer);
    this.pending.delete(key);
    this.emit(cur.event);
  }

  flushAll(): void {
    for (const key of [...this.pending.keys()]) this.flush(key);
  }
}

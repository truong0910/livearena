import type { GameAction } from '@livearena/shared';

interface Item {
  action: GameAction;
  priority: number;
  seq: number;
  enqueuedAt: number;
}

export interface ActionQueueOptions {
  /** Tối đa N action gửi đi trong bất kỳ cửa sổ 1 giây nào. */
  maxPerSec: number;
  maxSize?: number;
  /** Action chờ quá lâu sẽ bị bỏ (overlay không cần hành động cũ). */
  ttlMs?: number;
}

/**
 * Hàng đợi ưu tiên + giới hạn tần suất theo cửa sổ trượt 1 giây.
 * Ưu tiên cao ra trước; cùng ưu tiên thì FIFO. Khi đầy, bỏ phần tử ưu tiên thấp nhất.
 */
export class ActionQueue {
  private items: Item[] = [];
  private sentAt: number[] = [];
  private seq = 0;
  dropped = 0;

  constructor(private opts: ActionQueueOptions) {}

  setRate(maxPerSec: number): void {
    this.opts = { ...this.opts, maxPerSec };
  }

  get size(): number {
    return this.items.length;
  }

  push(action: GameAction, priority: number, now: number): void {
    const item: Item = { action, priority, seq: this.seq++, enqueuedAt: now };
    // Tìm vị trí chèn (mảng sắp giảm dần theo priority, tăng dần theo seq).
    let lo = 0;
    let hi = this.items.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.items[mid]!.priority >= priority) lo = mid + 1;
      else hi = mid;
    }
    this.items.splice(lo, 0, item);
    const max = this.opts.maxSize ?? 1000;
    if (this.items.length > max) {
      this.items.length = max;
      this.dropped++;
    }
  }

  /** Lấy các action được phép gửi tại thời điểm now. */
  take(now: number): GameAction[] {
    const ttl = this.opts.ttlMs ?? 15_000;
    while (this.sentAt.length && now - this.sentAt[0]! >= 1000) this.sentAt.shift();
    const out: GameAction[] = [];
    while (this.items.length && this.sentAt.length < this.opts.maxPerSec) {
      const item = this.items.shift()!;
      if (now - item.enqueuedAt > ttl) {
        this.dropped++;
        continue;
      }
      this.sentAt.push(now);
      out.push(item.action);
    }
    return out;
  }

  clear(): void {
    this.items = [];
  }
}

/** Loại sự kiện trùng id trong một cửa sổ thời gian (mặc định 30 giây). */
export class Deduper {
  private readonly seenAt = new Map<string, number>();
  private lastPrune = 0;

  constructor(private readonly windowMs = 30_000) {}

  /** Trả về true nếu id đã gặp trong cửa sổ (tức là sự kiện trùng). */
  isDuplicate(id: string, now: number): boolean {
    if (now - this.lastPrune > this.windowMs) this.prune(now);
    const t = this.seenAt.get(id);
    if (t !== undefined && now - t <= this.windowMs) return true;
    this.seenAt.set(id, now);
    return false;
  }

  private prune(now: number): void {
    for (const [id, t] of this.seenAt) if (now - t > this.windowMs) this.seenAt.delete(id);
    this.lastPrune = now;
  }

  get size(): number {
    return this.seenAt.size;
  }
}

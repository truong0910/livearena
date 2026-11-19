import type { LiveEvent, ProviderStatus } from '@livearena/shared';

export type EventHandler = (e: LiveEvent) => void;

/** Nguồn sự kiện có thể thay thế (TikTok thật, giả lập, sau này có thể thêm nền tảng khác). */
export interface EventProvider {
  readonly name: 'tiktok' | 'simulator';
  connect(opts: { username: string }): Promise<void>;
  disconnect(): Promise<void>;
  /** Đăng ký nhận sự kiện; trả về hàm hủy đăng ký. */
  on(handler: EventHandler): () => void;
  status(): ProviderStatus;
}

/** Tiện ích nhỏ quản lý danh sách handler. */
export class Emitter {
  private handlers = new Set<EventHandler>();

  on(handler: EventHandler): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  emit(e: LiveEvent): void {
    for (const h of this.handlers) h(e);
  }
}

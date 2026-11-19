import { SignConfig, TikTokLiveConnection } from 'tiktok-live-connector';
import type { HubStatus, ProviderStatus } from '@livearena/shared';
import type { Logger } from 'pino';
import { Emitter, type EventHandler, type EventProvider } from '../types';
import { backoffDelay } from '../backoff';
import { classifyError, type ClassifiedError } from './errors';
import { GiftStreakTracker } from './giftStreak';
import { normalize } from './normalize';
import type { RawEventName } from './raw';

/** Phần tối thiểu của TikTokLiveConnection mà provider dùng (để test bằng kết nối giả). */
export interface ConnectionLike {
  on(event: string, handler: (data: unknown) => void): unknown;
  connect(): Promise<unknown>;
  disconnect(): Promise<unknown>;
  removeAllListeners(): unknown;
}
export type ConnectionFactory = (username: string) => ConnectionLike;

export interface TikTokProviderOptions {
  log: Logger;
  signApiKey?: string | undefined;
  signApiBaseUrl?: string | undefined;
  maxRetries: () => number;
  onStatus: () => void;
  factory?: ConnectionFactory;
  now?: () => number;
}

const RAW_EVENTS: readonly RawEventName[] = [
  'chat',
  'gift',
  'like',
  'follow',
  'share',
  'member',
  'roomUser',
  'streamEnd',
];

let signConfigured = false;

export class TikTokProvider implements EventProvider {
  readonly name = 'tiktok' as const;
  private readonly emitter = new Emitter();
  private readonly streaks: GiftStreakTracker;
  private readonly factory: ConnectionFactory;
  private readonly now: () => number;
  private conn: ConnectionLike | null = null;
  /** Tăng mỗi lần tạo kết nối mới; sự kiện từ kết nối cũ bị bỏ qua. */
  private generation = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private state: HubStatus['tiktok'] = { status: 'idle' };

  constructor(private readonly opts: TikTokProviderOptions) {
    this.now = opts.now ?? Date.now;
    this.streaks = new GiftStreakTracker((e) => this.emitter.emit(e), 10_000, this.now);
    if (!signConfigured && opts.signApiBaseUrl) {
      // SignConfig phải được đặt trước khi tạo TikTokLiveConnection đầu tiên (theo README 2.5.0).
      SignConfig.basePath = opts.signApiBaseUrl;
      signConfigured = true;
    }
    this.factory =
      opts.factory ??
      ((username) =>
        // TikTokLiveConnection dùng typed-emitter; ép về interface tối thiểu ta cần.
        new TikTokLiveConnection(username, {
          ...(opts.signApiKey ? { signApiKey: opts.signApiKey } : {}),
          processInitialData: false,
          enableExtendedGiftInfo: false,
          fetchRoomInfoOnConnect: true,
        }) as unknown as ConnectionLike);
  }

  on(handler: EventHandler): () => void {
    return this.emitter.on(handler);
  }

  status(): ProviderStatus {
    return this.state.status;
  }

  info(): HubStatus['tiktok'] {
    return this.state;
  }

  private setState(next: HubStatus['tiktok']): void {
    this.state = next;
    this.opts.onStatus();
  }

  setViewerCount(viewerCount: number): void {
    this.state = { ...this.state, viewerCount };
  }

  /** Kết nối lần đầu; resolve sau lần thử đầu tiên (thành công hoặc lỗi đã phân loại). */
  async connect({ username }: { username: string }): Promise<void> {
    await this.disconnect();
    this.attempt = 0;
    this.setState({ status: 'connecting', username });
    await this.tryConnect(username);
  }

  private async tryConnect(username: string): Promise<void> {
    const gen = ++this.generation;
    const conn = this.factory(username);
    this.conn = conn;
    for (const name of RAW_EVENTS) {
      conn.on(name, (data) => {
        if (gen === this.generation) this.handleRaw(name, data);
      });
    }
    conn.on('disconnected', () => {
      if (gen === this.generation) this.handleDrop(username, new Error('WebSocket bị ngắt'));
    });
    conn.on('error', (err) => {
      if (gen === this.generation) this.opts.log.warn({ err }, 'tiktok connection error event');
    });
    try {
      await conn.connect();
      if (gen !== this.generation) return;
      this.attempt = 0;
      this.setState({ status: 'live', username, liveSince: this.now() });
      this.opts.log.info({ username }, 'Đã kết nối TikTok LIVE');
    } catch (err) {
      if (gen !== this.generation) return;
      this.fail(username, classifyError(err));
    }
  }

  private handleRaw(name: RawEventName, data: unknown): void {
    let n;
    try {
      n = normalize(name, data, this.now());
    } catch (err) {
      this.opts.log.warn({ err, name }, 'Không chuẩn hóa được sự kiện TikTok');
      return;
    }
    if (!n) return;
    if (n.kind === 'gift') {
      this.streaks.push(n.update);
      return;
    }
    this.emitter.emit(n.event);
    if (n.event.type === 'streamEnd') this.endStream();
  }

  private endStream(): void {
    const username = this.state.username;
    this.streaks.flushAll();
    this.generation++;
    void this.closeConn();
    this.setState({ status: 'offline', ...(username ? { username } : {}) });
    this.opts.log.info({ username }, 'Buổi live đã kết thúc');
  }

  private handleDrop(username: string, err: unknown): void {
    if (this.state.status === 'offline' || this.state.status === 'idle') return;
    this.streaks.flushAll();
    this.generation++;
    void this.closeConn();
    this.fail(username, {
      ...classifyError(err),
      code: 'network',
      retryable: true,
      message: 'Mất kết nối tới TikTok, đang thử kết nối lại...',
    });
  }

  private fail(username: string, error: ClassifiedError): void {
    const { retryable, ...publicError } = error;
    const max = this.opts.maxRetries();
    this.opts.log.warn(
      { username, code: error.code, detail: error.detail, attempt: this.attempt },
      'Kết nối TikTok thất bại',
    );
    if (!retryable || this.attempt >= max) {
      this.setState({
        status: error.code === 'not_live' ? 'offline' : 'error',
        username,
        error: publicError,
      });
      return;
    }
    const delay = backoffDelay(this.attempt);
    this.attempt++;
    this.setState({
      status: 'error',
      username,
      error: publicError,
      retry: { attempt: this.attempt, max, nextInMs: delay },
    });
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.setState({ ...this.state, status: 'connecting' });
      void this.tryConnect(username);
    }, delay);
  }

  private async closeConn(): Promise<void> {
    const conn = this.conn;
    this.conn = null;
    if (!conn) return;
    try {
      conn.removeAllListeners();
      await conn.disconnect();
    } catch (err) {
      this.opts.log.debug({ err }, 'Lỗi khi đóng kết nối TikTok (bỏ qua)');
    }
  }

  async disconnect(): Promise<void> {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.generation++;
    this.streaks.flushAll();
    await this.closeConn();
    if (this.state.status !== 'idle') this.setState({ status: 'idle' });
  }
}

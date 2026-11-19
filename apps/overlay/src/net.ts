import { ServerMessage } from '@livearena/shared';

export type SocketState = 'connecting' | 'open' | 'closed' | 'unauthorized';

export interface SocketHandlers {
  onMessage(msg: ServerMessage): void;
  onState(state: SocketState): void;
}

/** WebSocket tới server, tự kết nối lại (backoff 0.5s → 10s), validate mọi message bằng zod. */
export class OverlaySocket {
  private ws: WebSocket | null = null;
  private attempt = 0;
  private stopped = false;
  private pingTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly url: string,
    private readonly h: SocketHandlers,
  ) {}

  start(): void {
    this.connect();
  }

  private connect(): void {
    if (this.stopped) return;
    this.h.onState('connecting');
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.attempt = 0;
      this.h.onState('open');
      this.pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN)
          ws.send(JSON.stringify({ v: 1, kind: 'ping', payload: { t: Date.now() } }));
      }, 15_000);
    };
    ws.onmessage = (ev) => {
      let data: unknown;
      try {
        data = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      const msg = ServerMessage.safeParse(data);
      if (msg.success) this.h.onMessage(msg.data);
      else console.warn('[LiveArena] message không hợp lệ', msg.error.issues);
    };
    ws.onclose = (ev) => {
      if (this.pingTimer) clearInterval(this.pingTimer);
      this.ws = null;
      if (ev.code === 4401 || ev.code === 4404) {
        this.stopped = true;
        this.h.onState('unauthorized');
        return;
      }
      this.h.onState('closed');
      const delay = Math.min(10_000, 500 * 2 ** this.attempt++);
      setTimeout(() => this.connect(), delay);
    };
  }

  stop(): void {
    this.stopped = true;
    this.ws?.close();
  }
}

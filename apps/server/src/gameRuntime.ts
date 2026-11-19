import type { WebSocket } from 'ws';
import {
  makeMessage,
  type GameAction,
  type GameManifest,
  type LiveEvent,
  type OverlayConfig,
  type RuleSet,
} from '@livearena/shared';
import { evaluate } from './rules/engine';
import { ActionQueue } from './rules/queue';
import { RoomState } from './rules/room';

const MAX_BUFFERED_BYTES = 1_000_000;

export function sendJson(ws: WebSocket, data: string): void {
  if (ws.readyState === ws.OPEN && ws.bufferedAmount < MAX_BUFFERED_BYTES) ws.send(data);
}

/** Một game đang chạy: luật + cooldown + hàng đợi + trạng thái phòng + các overlay đang kết nối. */
export class GameRuntime {
  readonly room: RoomState;
  readonly queue: ActionQueue;
  readonly sockets = new Set<WebSocket>();
  private readonly cooldowns = new Map<string, number>();
  private config: OverlayConfig;

  constructor(
    readonly manifest: GameManifest,
    public rules: RuleSet,
    config: OverlayConfig,
    maxActionsPerSec: number,
  ) {
    this.config = config;
    this.room = new RoomState(manifest.id, config, manifest.round);
    this.queue = new ActionQueue({ maxPerSec: maxActionsPerSec });
  }

  handleEvent(e: LiveEvent, now: number, random: () => number): void {
    const res = evaluate(this.rules, e, { now, random, lastFired: (k) => this.cooldowns.get(k) });
    for (const k of res.fired) this.cooldowns.set(k, now);
    for (const a of res.actions) this.queue.push(a.action, a.priority, now);
    if (this.cooldowns.size > 10_000) {
      for (const [k, t] of this.cooldowns) if (now - t > 3_600_000) this.cooldowns.delete(k);
    }
  }

  /** Gửi các action đã tới lượt (theo giới hạn tần suất). */
  flush(now: number): void {
    for (const a of this.queue.take(now)) this.broadcast(this.room.apply(a, now));
  }

  tick(now: number): void {
    this.broadcast(this.room.tick(now));
  }

  /** Áp dụng action ngay, bỏ qua hàng đợi (dùng cho bảng xếp hạng). */
  direct(action: GameAction, now: number): void {
    this.broadcast(this.room.apply(action, now));
  }

  setConfig(config: OverlayConfig, maxActionsPerSec: number): void {
    this.config = config;
    this.queue.setRate(maxActionsPerSec);
    this.broadcast(this.room.setConfig(config));
    const msg = JSON.stringify(makeMessage('config', config));
    for (const ws of this.sockets) sendJson(ws, msg);
  }

  attach(ws: WebSocket): void {
    this.sockets.add(ws);
    sendJson(ws, JSON.stringify(makeMessage('config', this.config)));
    sendJson(ws, JSON.stringify(makeMessage('snapshot', this.room.snapshot())));
    ws.once('close', () => this.sockets.delete(ws));
  }

  private broadcast(actions: GameAction[]): void {
    for (const a of actions) {
      const msg = JSON.stringify(makeMessage('action', a));
      for (const ws of this.sockets) sendJson(ws, msg);
    }
  }
}

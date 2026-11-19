import type { WebSocket } from 'ws';
import type { Logger } from 'pino';
import {
  GAMES,
  makeMessage,
  type HubStatus,
  type LiveEvent,
  type RuleSet,
  type Settings,
  type SimulateRequest,
} from '@livearena/shared';
import type { Store } from './db/store';
import { GameRuntime, sendJson } from './gameRuntime';
import { Deduper } from './pipeline/dedupe';
import { LikeAggregator } from './pipeline/likeAggregator';
import { SimulatorProvider } from './providers/simulator';
import { TikTokProvider, type ConnectionFactory } from './providers/tiktok/provider';

const RECENT_EVENTS = 200;
const MAX_TEXT = 200;
const MAX_NICK = 40;

export interface HubOptions {
  store: Store;
  log: Logger;
  signApiKey?: string | undefined;
  signApiBaseUrl?: string | undefined;
  tiktokFactory?: ConnectionFactory;
  random?: () => number;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Cắt bớt chuỗi quá dài từ người xem (không escape ở đây: overlay/dashboard không render HTML). */
function clip(e: LiveEvent): LiveEvent {
  if (!('user' in e)) return e;
  const user =
    e.user.nickname.length > MAX_NICK ? { ...e.user, nickname: e.user.nickname.slice(0, MAX_NICK) } : e.user;
  if (e.type === 'chat') return { ...e, user, text: e.text.slice(0, MAX_TEXT) };
  return { ...e, user };
}

/** Trung tâm điều phối: providers → dedupe/gộp like → lọc → thống kê → Rules Engine → overlay. */
export class Hub {
  readonly tiktok: TikTokProvider;
  readonly simulator: SimulatorProvider;
  readonly games = new Map<string, GameRuntime>();
  private readonly dedupe = new Deduper(30_000);
  private readonly likes: LikeAggregator;
  private readonly dashboards = new Set<WebSocket>();
  private readonly recent: { event: LiveEvent; filtered: boolean }[] = [];
  private readonly timers: ReturnType<typeof setInterval>[] = [];
  private readonly random: () => number;
  private settings: Settings;
  private banned: RegExp | null = null;
  private lastTopJson = '[]';
  private lastViewerBroadcast = 0;
  sessionId: number;

  constructor(private readonly opts: HubOptions) {
    const { store, log } = opts;
    this.random = opts.random ?? Math.random;
    this.settings = store.getSettings();
    this.setBanned(this.settings.bannedWords);
    this.sessionId = store.currentSession();
    this.likes = new LikeAggregator((e) => this.process(e), 1_000);
    this.tiktok = new TikTokProvider({
      log,
      signApiKey: opts.signApiKey,
      signApiBaseUrl: opts.signApiBaseUrl,
      maxRetries: () => this.settings.maxRetries,
      onStatus: () => this.broadcastStatus(),
      ...(opts.tiktokFactory ? { factory: opts.tiktokFactory } : {}),
    });
    this.simulator = new SimulatorProvider(this.random);
    this.tiktok.on((e) => this.ingest(e));
    this.simulator.on((e) => this.ingest(e));
    for (const g of GAMES) {
      this.games.set(
        g.id,
        new GameRuntime(g, store.getRules(g.id), this.settings, this.settings.maxActionsPerSec),
      );
    }
    const top = store.topGifters(this.sessionId);
    this.lastTopJson = JSON.stringify(top);
    for (const g of this.games.values()) g.direct({ type: 'top', entries: top }, Date.now());
  }

  start(): void {
    this.timers.push(
      setInterval(() => {
        const now = Date.now();
        for (const g of this.games.values()) g.flush(now);
      }, 50),
      setInterval(() => {
        const now = Date.now();
        for (const g of this.games.values()) g.tick(now);
      }, 1_000),
      setInterval(() => this.opts.store.pruneEventLog(), 3_600_000),
    );
    this.opts.store.pruneEventLog();
  }

  async stop(): Promise<void> {
    for (const t of this.timers) clearInterval(t);
    this.likes.flushAll();
    await this.simulator.disconnect();
    await this.tiktok.disconnect();
  }

  /** Điểm vào của mọi sự kiện từ mọi provider. */
  ingest(e: LiveEvent): void {
    if (this.dedupe.isDuplicate(e.id, Date.now())) return;
    if (e.type === 'like') this.likes.push(e);
    else this.process(e);
  }

  private process(raw: LiveEvent): void {
    const e = clip(raw);
    const now = Date.now();
    const filtered = e.type === 'chat' && this.banned !== null && this.banned.test(e.text);
    this.pushRecent(e, filtered);
    if (e.type === 'roomStats') {
      if (e.source === 'tiktok') this.tiktok.setViewerCount(e.viewerCount);
      if (now - this.lastViewerBroadcast > 2_000) {
        this.lastViewerBroadcast = now;
        this.broadcastStatus();
      }
      return;
    }
    try {
      this.opts.store.recordStats(this.sessionId, e);
      if (this.settings.eventLog) this.opts.store.logEvent(this.sessionId, e);
    } catch (err) {
      this.opts.log.error({ err }, 'Không ghi được thống kê vào SQLite');
    }
    if (filtered) return;
    for (const g of this.games.values()) g.handleEvent(e, now, this.random);
    if (e.type === 'gift') this.refreshTop(now);
  }

  private refreshTop(now: number): void {
    const top = this.opts.store.topGifters(this.sessionId, 3);
    const json = JSON.stringify(top);
    if (json === this.lastTopJson) return;
    this.lastTopJson = json;
    for (const g of this.games.values()) g.direct({ type: 'top', entries: top }, now);
  }

  private pushRecent(event: LiveEvent, filtered: boolean): void {
    this.recent.push({ event, filtered });
    if (this.recent.length > RECENT_EVENTS) this.recent.shift();
    const msg = JSON.stringify(makeMessage('event', { event, filtered }));
    for (const ws of this.dashboards) sendJson(ws, msg);
  }

  status(): HubStatus {
    const overlays: Record<string, number> = {};
    for (const [id, g] of this.games) overlays[id] = g.sockets.size;
    return {
      tiktok: this.tiktok.info(),
      simulator: { auto: this.simulator.auto, ratePerSec: this.simulator.ratePerSec },
      sessionId: this.sessionId,
      overlays,
    };
  }

  broadcastStatus(): void {
    const msg = JSON.stringify(makeMessage('status', this.status()));
    for (const ws of this.dashboards) sendJson(ws, msg);
  }

  attachDashboard(ws: WebSocket): void {
    this.dashboards.add(ws);
    ws.once('close', () => this.dashboards.delete(ws));
    sendJson(ws, JSON.stringify(makeMessage('status', this.status())));
    for (const r of this.recent) sendJson(ws, JSON.stringify(makeMessage('event', r)));
  }

  attachOverlay(game: string, ws: WebSocket): boolean {
    const g = this.games.get(game);
    if (!g) return false;
    g.attach(ws);
    ws.once('close', () => this.broadcastStatus());
    this.broadcastStatus();
    return true;
  }

  /** Đóng mọi overlay (sau khi đổi token). */
  closeOverlays(code: number, reason: string): void {
    for (const g of this.games.values()) for (const ws of g.sockets) ws.close(code, reason);
  }

  async connectTikTok(username: string): Promise<void> {
    this.sessionId = this.opts.store.startSession(username);
    this.lastTopJson = '[]';
    for (const g of this.games.values()) g.direct(g.room.resetTop(), Date.now());
    await this.tiktok.connect({ username });
  }

  resetSession(): void {
    this.sessionId = this.opts.store.startSession(this.tiktok.info().username ?? null);
    this.lastTopJson = '[]';
    for (const g of this.games.values()) g.direct(g.room.resetTop(), Date.now());
    this.broadcastStatus();
  }

  simulate(req: SimulateRequest): void {
    this.simulator.simulate(req);
  }

  setAutoSim(enabled: boolean, ratePerSec: number): void {
    this.simulator.setAuto(enabled, ratePerSec);
    this.broadcastStatus();
  }

  getSettings(): Settings {
    return this.settings;
  }

  applySettings(s: Settings): void {
    this.settings = s;
    this.opts.store.saveSettings(s);
    this.setBanned(s.bannedWords);
    for (const g of this.games.values()) g.setConfig(s, s.maxActionsPerSec);
  }

  setRules(game: string, rules: RuleSet): void {
    const g = this.games.get(game);
    if (!g) throw new Error(`Game không tồn tại: ${game}`);
    g.rules = rules;
  }

  private setBanned(words: string[]): void {
    const clean = words.map((w) => w.trim()).filter(Boolean);
    this.banned = clean.length ? new RegExp(clean.map(escapeRegex).join('|'), 'iu') : null;
  }
}

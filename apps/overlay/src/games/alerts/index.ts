import { Container, Graphics, Sprite, Text, type Application, type Ticker } from 'pixi.js';
import type { GameAction, GameActionOf, RoomSnapshot } from '@livearena/shared';
import type { Game, GameContext } from '../../types';

type Alert = GameActionOf<'alert'>;

const ALERT_MS = 4000;
const SLIDE_MS = 450;
const MAX_LANES = 8;
const LANE_TOP = 760;
const LANE_GAP = 110;
const CHAT_SPEED = 300; // px/s
const MAX_QUEUE = 40;
const CARD_W = 900;
const CARD_H = 190;

const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';

function alertLine(a: Alert): string {
  if (a.kind === 'gift') return `đã tặng ${a.giftName ?? 'quà'} ×${a.count ?? 1}`;
  if (a.kind === 'follow') return 'vừa follow kênh! ❤';
  return 'đã chia sẻ buổi live! ↗';
}

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

/** Overlay thông báo: thẻ trượt vào/ra cho quà/follow/share + bình luận bay ngang (danmaku). */
export class AlertsGame implements Game {
  readonly id = 'alerts';
  private app!: Application;
  private ctx!: GameContext;
  private readonly queue: Alert[] = [];
  private card: { root: Container; elapsed: number } | null = null;
  private chatEnabled = true;
  private readonly chatLayer = new Container();
  private readonly lanes: (Text | null)[] = Array.from({ length: MAX_LANES }, () => null);
  private readonly chatQueue: GameActionOf<'chat'>[] = [];
  private shown = 0;

  private readonly tick = (t: Ticker) => this.update(t.deltaMS);

  async init(app: Application, ctx: GameContext): Promise<void> {
    this.app = app;
    this.ctx = ctx;
    this.chatEnabled = ctx.params.get('chat') !== '0';
    app.stage.addChild(this.chatLayer);
    app.ticker.add(this.tick);
  }

  applySnapshot(_s: RoomSnapshot): void {
    // Alerts không có trạng thái lâu dài cần khôi phục.
  }

  handle(action: GameAction): void {
    if (action.type === 'alert') {
      this.queue.push(action);
      // Giữ hàng đợi gọn: bỏ thông báo không phải quà trước, rồi tới cái cũ nhất.
      while (this.queue.length > MAX_QUEUE) {
        const i = this.queue.findIndex((a) => a.kind !== 'gift');
        this.queue.splice(i >= 0 ? i : 0, 1);
      }
      if (action.kind === 'gift') this.ctx.sound?.gift(action.diamonds ?? 1);
    } else if (action.type === 'chat' && this.chatEnabled) {
      this.chatQueue.push(action);
      if (this.chatQueue.length > MAX_QUEUE) this.chatQueue.shift();
    }
  }

  private buildCard(a: Alert): Container {
    const root = new Container();
    const accent = a.kind === 'gift' ? 0xf59e0b : a.kind === 'follow' ? 0xec4899 : 0x22d3ee;
    root.addChild(
      new Graphics()
        .roundRect(0, 0, CARD_W, CARD_H, 36)
        .fill({ color: 0x140b2e, alpha: 0.88 })
        .stroke({ color: accent, width: 6 }),
    );
    const name = new Text({
      text: clip(a.user.nickname, 22),
      style: { fontFamily: FONT, fontSize: 52, fontWeight: '800', fill: '#ffffff' },
    });
    name.position.set(200, 30);
    const line = new Text({
      text: alertLine(a),
      style: { fontFamily: FONT, fontSize: 40, fontWeight: '600', fill: accent },
    });
    line.position.set(200, 104);
    const iconBg = new Graphics().circle(100, CARD_H / 2, 70).fill({ color: accent, alpha: 0.25 });
    root.addChild(iconBg, name, line);
    const img = a.kind === 'gift' ? a.imageUrl : a.user.avatarUrl;
    void this.ctx.avatars.get(img).then((tex) => {
      if (!tex || root.destroyed) return;
      const s = new Sprite(tex);
      s.anchor.set(0.5);
      s.position.set(100, CARD_H / 2);
      s.width = s.height = 120;
      root.addChild(s);
    });
    root.position.set(-CARD_W, 140);
    return root;
  }

  private update(dt: number): void {
    // --- Thẻ thông báo ---
    if (!this.card && this.queue.length) {
      const root = this.buildCard(this.queue.shift()!);
      this.app.stage.addChild(root);
      this.card = { root, elapsed: 0 };
      this.shown++;
    }
    if (this.card) {
      const c = this.card;
      c.elapsed += dt;
      const targetX = (this.ctx.width - CARD_W) / 2;
      const ease = (p: number) => 1 - (1 - Math.min(1, p)) ** 3;
      if (c.elapsed < SLIDE_MS) c.root.x = -CARD_W + (targetX + CARD_W) * ease(c.elapsed / SLIDE_MS);
      else if (c.elapsed < ALERT_MS - SLIDE_MS) c.root.x = targetX;
      else c.root.x = targetX + (this.ctx.width + 100) * ease((c.elapsed - (ALERT_MS - SLIDE_MS)) / SLIDE_MS);
      if (c.elapsed >= ALERT_MS) {
        c.root.destroy({ children: true });
        this.card = null;
      }
    }
    // --- Bình luận bay ---
    for (let i = 0; i < MAX_LANES; i++) {
      const t = this.lanes[i];
      if (!t) continue;
      t.x -= (CHAT_SPEED * dt) / 1000;
      if (t.x + t.width < 0) {
        t.destroy();
        this.lanes[i] = null;
      }
    }
    while (this.chatQueue.length) {
      const lane = this.lanes.findIndex((t) => !t || t.x + t.width < this.ctx.width - 80);
      if (lane < 0) break;
      const c = this.chatQueue.shift()!;
      const t = new Text({
        text: `${clip(c.user.nickname, 18)}: ${clip(c.text, 60)}`,
        style: {
          fontFamily: FONT,
          fontSize: 46,
          fontWeight: '700',
          fill: '#ffffff',
          stroke: { color: '#000000', width: 8 },
        },
      });
      t.position.set(this.ctx.width, LANE_TOP + lane * LANE_GAP);
      this.chatLayer.addChild(t);
      // Dòng cũ trong lane vẫn bay tiếp: giữ tham chiếu mới nhất để kiểm tra khoảng trống.
      const prev = this.lanes[lane];
      if (prev) this.trailing.add(prev);
      this.lanes[lane] = t;
    }
    for (const t of this.trailing) {
      t.x -= (CHAT_SPEED * dt) / 1000;
      if (t.x + t.width < 0) {
        t.destroy();
        this.trailing.delete(t);
      }
    }
  }

  /** Các dòng chat đã bị dòng mới "đè lane" nhưng vẫn đang bay trên màn hình. */
  private readonly trailing = new Set<Text>();

  destroy(): void {
    this.app.ticker.remove(this.tick);
    this.card?.root.destroy({ children: true });
    this.chatLayer.destroy({ children: true });
  }

  debugState(): Record<string, unknown> {
    return {
      alertsShown: this.shown,
      alertQueue: this.queue.length,
      chatsOnScreen: this.lanes.filter(Boolean).length + this.trailing.size,
      currentAlert: this.card !== null,
    };
  }
}

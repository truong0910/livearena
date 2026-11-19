import { Container, Graphics, Sprite, type Application, type Ticker } from 'pixi.js';
import type { GameAction, GameActionOf, LiveUser, OverlayConfig, RoomSnapshot } from '@livearena/shared';
import type { Game, GameContext } from '../../types';
import { createArt, type Art } from './art';
import { Backdrop } from './backdrop';
import { Dancer } from './dancer';
import { Fireworks } from './fireworks';
import { Hud } from './hud';

const FLOOR = { x0: 90, x1: 990, y0: 900, y1: 1790 };
const BOOM_SPEED = 2.4;
const SPOT_ZOOM = 1.7;

type Spotlight = GameActionOf<'spotlight'>;

/** Game chính "Sàn Nhảy LIVE". */
export class DanceFloorGame implements Game {
  readonly id = 'dance-floor';
  private app!: Application;
  private ctx!: GameContext;
  private art!: Art;
  private backdrop!: Backdrop;
  private hud!: Hud;
  private fireworks!: Fireworks;
  /** Lớp bị zoom khi spotlight: sàn, nhân vật, pháo hoa. */
  private readonly world = new Container();
  private readonly dancersLayer = new Container();
  private readonly dim = new Graphics();
  private glow!: Sprite;
  private readonly dancers = new Map<string, Dancer>();
  private readonly leaving = new Set<Dancer>();
  private readonly topRanks = new Map<string, number>();
  private readonly spotQueue: Spotlight[] = [];
  private spot: { action: Spotlight; left: number } | null = null;
  private time = 0;
  private config: OverlayConfig | null = null;

  private readonly tick = (t: Ticker) => this.update(t.deltaMS);

  async init(app: Application, ctx: GameContext): Promise<void> {
    this.app = app;
    this.ctx = ctx;
    this.config = ctx.config;
    this.art = createArt(app.renderer);
    const transparent = ctx.params.get('transparent') === '1';
    this.backdrop = new Backdrop(this.art, app.renderer, ctx.width, ctx.height, transparent);
    this.hud = new Hud(ctx.width);
    this.fireworks = new Fireworks(this.art.particle);
    this.dim.rect(-ctx.width, -ctx.height, ctx.width * 3, ctx.height * 3).fill(0x000000);
    this.dim.alpha = 0;
    this.glow = new Sprite(this.art.glow);
    this.glow.anchor.set(0.5);
    this.glow.blendMode = 'add';
    this.glow.visible = false;
    this.dancersLayer.sortableChildren = true;
    this.world.pivot.set(ctx.width / 2, ctx.height / 2);
    this.world.position.set(ctx.width / 2, ctx.height / 2);
    this.world.addChild(this.backdrop.back, this.dim, this.glow, this.dancersLayer, this.fireworks.container);
    app.stage.addChild(this.world, this.backdrop.beams, this.hud.root);
    app.ticker.add(this.tick);
  }

  onConfig(config: OverlayConfig): void {
    this.config = config;
  }

  /** Chọn chỗ đứng: lấy mẫu vài điểm ngẫu nhiên, chọn điểm xa người khác nhất (rải đều sàn). */
  private pickSpot(): { x: number; y: number } {
    let best = { x: 540, y: 1300 };
    let bestDist = -1;
    for (let k = 0; k < 10; k++) {
      const c = {
        x: FLOOR.x0 + Math.random() * (FLOOR.x1 - FLOOR.x0),
        y: FLOOR.y0 + Math.random() * (FLOOR.y1 - FLOOR.y0),
      };
      let nearest = Infinity;
      for (const d of this.dancers.values()) {
        const dx = d.root.x - c.x;
        const dy = (d.root.y - c.y) * 1.6;
        nearest = Math.min(nearest, dx * dx + dy * dy);
      }
      if (nearest > bestDist) {
        bestDist = nearest;
        best = c;
      }
    }
    return best;
  }

  private addDancer(user: LiveUser, lastActive: number, animateIn: boolean): Dancer {
    const existing = this.dancers.get(user.id);
    if (existing) {
      existing.user = user;
      existing.lastActive = lastActive;
      return existing;
    }
    const { x, y } = this.pickSpot();
    const d = new Dancer(user, this.art, x, y, lastActive, animateIn);
    d.setCrown(this.topRanks.get(user.id) ?? null);
    this.dancers.set(user.id, d);
    this.dancersLayer.addChild(d.root);
    void this.ctx.avatars.get(user.avatarUrl).then((tex) => {
      if (tex && this.dancers.get(user.id) === d) d.setAvatar(this.art.roundAvatar(tex));
    });
    return d;
  }

  private removeDancer(userId: string, animate: boolean): void {
    const d = this.dancers.get(userId);
    if (!d) return;
    this.dancers.delete(userId);
    if (animate) {
      d.leave();
      this.leaving.add(d);
    } else d.destroy();
  }

  applySnapshot(s: RoomSnapshot): void {
    for (const id of [...this.dancers.keys()]) this.removeDancer(id, false);
    this.applyTop(s.top);
    for (const p of s.players) {
      const d = this.addDancer(p.user, p.lastActive, false);
      d.setBadge(p.badges.includes('fan'));
    }
    this.hud.setEnergy(s.energy.value, s.energy.max);
    const boomLeft = s.boomUntil - Date.now();
    if (boomLeft > 0) this.hud.boom(boomLeft / 1000);
  }

  private applyTop(entries: GameActionOf<'top'>['entries']): void {
    this.topRanks.clear();
    entries.slice(0, 3).forEach((e, i) => this.topRanks.set(e.user.id, i));
    for (const [id, d] of this.dancers) d.setCrown(this.topRanks.get(id) ?? null);
    this.hud.setTop(entries);
  }

  handle(a: GameAction): void {
    const now = Date.now();
    switch (a.type) {
      case 'joinFloor':
        this.addDancer(a.user, now, true);
        return;
      case 'leaveFloor':
        this.removeDancer(a.userId, true);
        return;
      case 'dance':
        this.addDancer(a.user, now, true).dance(a.style, a.seconds);
        return;
      case 'badge':
        this.addDancer(a.user, now, true).setBadge(true);
        return;
      case 'energy':
        this.hud.setEnergy(a.value, a.max);
        return;
      case 'boom':
        this.hud.boom(a.seconds);
        this.ctx.sound?.boom();
        return;
      case 'firework': {
        const d = this.addDancer(a.user, now, true);
        const head = d.headPosition();
        this.fireworks.launch(head.x, head.y, a.scale);
        this.ctx.sound?.gift(a.diamonds);
        return;
      }
      case 'spotlight':
        this.addDancer(a.user, now, true);
        if (this.spotQueue.length < 10) this.spotQueue.push(a);
        return;
      case 'top':
        this.applyTop(a.entries);
        return;
      default:
        return;
    }
  }

  private updateSpotlight(dt: number): void {
    if (!this.spot && this.spotQueue.length) {
      const action = this.spotQueue.shift()!;
      if (this.dancers.has(action.user.id)) {
        this.spot = { action, left: action.seconds * 1000 };
        const gift = action.giftName ? ` tặng ${action.giftName}!` : '!';
        this.hud.showSpotlight(`${action.user.nickname}${gift}`);
      }
    }
    const { width, height } = this.ctx;
    let tx = width / 2;
    let ty = height / 2;
    let ts = 1;
    if (this.spot) {
      this.spot.left -= dt;
      const d = this.dancers.get(this.spot.action.user.id);
      if (!d || this.spot.left <= 0) {
        this.spot = null;
        this.hud.showSpotlight(null);
      } else {
        ts = SPOT_ZOOM;
        // Giữ khung zoom nằm trọn trong sân khấu 1080×1920 (không lộ mép ngoài nền khi người tặng đứng sát biên).
        const halfW = width / 2 / ts;
        const halfH = height / 2 / ts;
        tx = Math.min(width - halfW, Math.max(halfW, d.root.x));
        ty = Math.min(height - halfH, Math.max(halfH, d.root.y - 120 * d.root.scale.y));
        this.glow.position.set(d.root.x, d.root.y);
        this.glow.scale.set(d.root.scale.x);
      }
    }
    const k = Math.min(1, dt / 250);
    this.world.pivot.x += (tx - this.world.pivot.x) * k;
    this.world.pivot.y += (ty - this.world.pivot.y) * k;
    this.world.scale.set(this.world.scale.x + (ts - this.world.scale.x) * k);
    this.dim.alpha += ((this.spot ? 0.55 : 0) - this.dim.alpha) * k;
    // Lớp phủ toàn màn hình vẫn tốn fill-rate dù alpha = 0 → tắt hẳn khi không dùng.
    this.dim.visible = this.dim.alpha > 0.01;
    this.glow.visible = this.spot !== null;
  }

  private update(dt: number): void {
    this.time += dt / 1000;
    const booming = this.hud.booming;
    const speed = booming ? BOOM_SPEED : 1;
    const now = Date.now();
    const idleMs = (this.config?.idleTimeoutSec ?? 300) * 1000;
    for (const d of this.dancers.values()) {
      // Mờ dần trong 20% thời gian cuối trước khi bị cho rời sàn vì không tương tác.
      const idle = now - d.lastActive;
      const fade =
        idle > idleMs * 0.8 ? Math.max(0.35, 1 - ((idle - idleMs * 0.8) / (idleMs * 0.2)) * 0.65) : 1;
      d.update(dt, this.time, speed, fade);
    }
    for (const d of this.leaving) {
      if (!d.update(dt, this.time, speed, 0)) {
        d.destroy();
        this.leaving.delete(d);
      }
    }
    this.fireworks.update(dt);
    this.backdrop.update(this.time, booming);
    this.hud.update(dt, this.time);
    this.updateSpotlight(dt);
  }

  destroy(): void {
    this.app.ticker.remove(this.tick);
    this.world.destroy({ children: true });
    this.hud.root.destroy({ children: true });
    this.backdrop.beams.destroy({ children: true });
  }

  debugState(): Record<string, unknown> {
    return {
      players: this.dancers.size,
      names: [...this.dancers.values()].map((d) => d.user.nickname),
      particles: this.fireworks.activeParticles,
      rockets: this.fireworks.activeRockets,
      bursts: this.fireworks.bursts,
      energy: this.hud.energyValue,
      booming: this.hud.booming,
      spotlight: this.spot?.action.user.nickname ?? null,
      top: [...this.topRanks.keys()],
    };
  }
}

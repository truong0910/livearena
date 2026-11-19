import { Container, Graphics, Sprite, Text, type Application, type Texture, type Ticker } from 'pixi.js';
import { findGame, type GameAction, type LiveUser, type RoomSnapshot } from '@livearena/shared';
import type { Game, GameContext } from '../../types';
import { Celebration, backdrop, clip, label } from '../common';

const LANES = 8;
const TOP = 440;
const LANE_H = 140;
const START_X = 110;
const FINISH_X = 960;
const LANE_COLORS = [0xff4d6d, 0xff9f1c, 0xffd166, 0x06d6a0, 0x4dd4ff, 0x7b8cff, 0xb388ff, 0xf72585];

interface Racer {
  user: LiveUser;
  score: number;
}

interface Lane {
  root: Container;
  heart: Sprite;
  name: Text;
  points: Text;
  id: string | null;
  x: number;
}

/** Đua Tim: 8 làn hiển thị 8 người đang dẫn; like đẩy tim của chính mình tiến về đích. */
export class HeartRaceGame implements Game {
  readonly id = 'heart-race';
  private app!: Application;
  private ctx!: GameContext;
  private readonly target = findGame('heart-race')?.round?.target ?? 500;
  private readonly racers = new Map<string, Racer>();
  private readonly lanes: Lane[] = [];
  private footer!: Text;
  private celebration!: Celebration;
  private laneTimer = 0;
  private wins = 0;

  private readonly tick = (t: Ticker) => this.update(t.deltaMS);

  async init(app: Application, ctx: GameContext): Promise<void> {
    this.app = app;
    this.ctx = ctx;
    const w = ctx.width;
    if (ctx.params.get('transparent') !== '1') backdrop(app, w, ctx.height, 0x2a0f2e, 0x0f0a1c);
    const title = label('ĐUA TIM', 96, '#ff6b8a');
    title.anchor.set(0.5, 0);
    title.position.set(w / 2, 60);
    const tip = label('Bình luận để vào đua · Thả tim để chạy · Quà để tăng tốc', 32, '#ffe066');
    tip.anchor.set(0.5, 0);
    tip.position.set(w / 2, 190);
    app.stage.addChild(title, tip);

    const track = new Graphics();
    for (let i = 0; i < LANES; i++) {
      const y = TOP + i * LANE_H;
      track
        .roundRect(40, y + 10, w - 80, LANE_H - 20, 24)
        .fill({ color: 0xffffff, alpha: i % 2 ? 0.05 : 0.09 });
    }
    // Vạch đích ô cờ
    for (let r = 0; r < (LANES * LANE_H) / 30; r++) {
      for (let c = 0; c < 2; c++) {
        track.rect(FINISH_X + 20 + c * 15, TOP + r * 30, 15, 30).fill((r + c) % 2 ? 0xffffff : 0x111111);
      }
    }
    app.stage.addChild(track);
    const heartTex = this.heartTexture();
    for (let i = 0; i < LANES; i++) {
      const root = new Container();
      root.y = TOP + i * LANE_H + LANE_H / 2;
      const heart = new Sprite(heartTex);
      heart.anchor.set(0.5);
      heart.tint = LANE_COLORS[i]!;
      const name = label('', 30);
      name.anchor.set(0, 0.5);
      name.position.set(60, -26);
      const points = label('', 28, '#ffe066');
      points.anchor.set(0, 0.5);
      points.position.set(60, 24);
      root.addChild(name, points, heart);
      root.visible = false;
      app.stage.addChild(root);
      this.lanes.push({ root, heart, name, points, id: null, x: START_X });
    }
    this.footer = label('', 34, '#d8d2ee');
    this.footer.anchor.set(0.5, 0);
    this.footer.position.set(w / 2, TOP + LANES * LANE_H + 30);
    this.celebration = new Celebration(app, w, 760);
    app.stage.addChild(this.footer, this.celebration.root);
    this.updateFooter();
    app.ticker.add(this.tick);
  }

  private heartTexture(): Texture {
    const g = new Graphics()
      .circle(-22, -12, 26)
      .circle(22, -12, 26)
      .poly([-46, -2, 46, -2, 0, 50])
      .fill(0xffffff)
      .circle(-28, -20, 8)
      .fill({ color: 0xffffff, alpha: 0.6 });
    const t = this.app.renderer.generateTexture({ target: g, resolution: 1, antialias: true });
    g.destroy();
    return t;
  }

  applySnapshot(s: RoomSnapshot): void {
    this.racers.clear();
    for (const p of s.players) this.racers.set(p.user.id, { user: p.user, score: p.score });
    this.assignLanes();
  }

  handle(a: GameAction): void {
    if (a.type === 'joinFloor') {
      if (!this.racers.has(a.user.id)) this.racers.set(a.user.id, { user: a.user, score: 0 });
    } else if (a.type === 'score') {
      this.racers.set(a.user.id, { user: a.user, score: a.total });
      const lane = this.lanes.find((l) => l.id === a.user.id);
      if (lane) lane.heart.scale.set(1.35);
    } else if (a.type === 'leaveFloor') {
      this.racers.delete(a.userId);
    } else if (a.type === 'roundWin' && a.user) {
      this.wins++;
      for (const r of this.racers.values()) r.score = 0;
      this.celebration.show(`${clip(a.user.nickname, 14)} VỀ ĐÍCH!`, 'Vòng đua mới bắt đầu', '#ff6b8a');
      this.ctx.sound?.boom();
    }
  }

  /** 8 người điểm cao nhất được lên làn; ai còn trong top giữ nguyên làn của mình. */
  private assignLanes(): void {
    const top = [...this.racers.values()].sort((a, b) => b.score - a.score).slice(0, LANES);
    const keep = new Set(top.map((r) => r.user.id));
    for (const lane of this.lanes) if (lane.id && !keep.has(lane.id)) lane.id = null;
    for (const r of top) {
      if (this.lanes.some((l) => l.id === r.user.id)) continue;
      const free = this.lanes.find((l) => l.id === null);
      if (!free) break;
      free.id = r.user.id;
      free.x = START_X;
    }
    for (const lane of this.lanes) {
      const r = lane.id ? this.racers.get(lane.id) : undefined;
      lane.root.visible = !!r;
      if (!r) continue;
      const name = clip(r.user.nickname, 16);
      if (lane.name.text !== name) lane.name.text = name;
      const pts = `${r.score.toLocaleString('vi-VN')} / ${this.target}`;
      if (lane.points.text !== pts) lane.points.text = pts;
    }
    this.updateFooter();
  }

  private updateFooter(): void {
    const text = this.racers.size
      ? `${this.racers.size} tay đua · Về đích: ${this.target} điểm`
      : 'Bình luận để vào đường đua!';
    if (this.footer.text !== text) this.footer.text = text;
  }

  private update(dt: number): void {
    this.laneTimer -= dt;
    if (this.laneTimer <= 0) {
      this.laneTimer = 400; // sắp xếp lại làn và chữ tối đa ~2.5 lần/giây
      this.assignLanes();
    }
    const now = performance.now();
    this.lanes.forEach((lane, i) => {
      const r = lane.id ? this.racers.get(lane.id) : undefined;
      if (!r) return;
      const goal = START_X + Math.min(1, r.score / this.target) * (FINISH_X - START_X);
      lane.x += (goal - lane.x) * Math.min(1, dt / 250);
      lane.heart.x = lane.x;
      lane.heart.y = Math.sin(now / 160 + i) * 6;
      const s = lane.heart.scale.x;
      if (s > 1) lane.heart.scale.set(Math.max(1, s - dt / 600));
      // Tên đứng bên phải tim khi còn ở nửa đầu đường đua, chuyển sang bên trái khi gần đích.
      const right = lane.x < (START_X + FINISH_X) / 2;
      const ax = right ? 0 : 1;
      if (lane.name.anchor.x !== ax) {
        lane.name.anchor.set(ax, 0.5);
        lane.points.anchor.set(ax, 0.5);
      }
      lane.name.x = lane.points.x = lane.x + (right ? 64 : -64);
    });
    this.celebration.update(dt);
  }

  destroy(): void {
    this.app.ticker.remove(this.tick);
    this.app.stage.removeChildren().forEach((c) => c.destroy({ children: true }));
  }

  debugState(): Record<string, unknown> {
    const leader = [...this.racers.values()].sort((a, b) => b.score - a.score)[0];
    return {
      racers: this.racers.size,
      lanes: this.lanes.filter((l) => l.id).length,
      leader: leader ? { name: leader.user.nickname, score: leader.score } : null,
      wins: this.wins,
    };
  }
}

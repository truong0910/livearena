import { Container, Graphics, Text, type Application, type Ticker } from 'pixi.js';
import {
  DEFAULT_WHEEL_PRIZES,
  type GameAction,
  type GameActionOf,
  type RoomSnapshot,
} from '@livearena/shared';
import type { Game, GameContext } from '../../types';
import { Celebration, backdrop, clip, label } from '../common';

type Spin = GameActionOf<'spin'>;

const CX = 540;
const CY = 960;
const R = 420;
const SPIN_MS = 5200;
const RESULT_MS = 4000;
const MAX_QUEUE = 30;
const COLORS = [
  0xff4d6d, 0xffd166, 0x06d6a0, 0x4dd4ff, 0xb388ff, 0xff9f1c, 0xf72585, 0x90e0ef, 0x7cff6b, 0xffaacc,
  0x9bb7ff, 0xffe066,
];

const easeOut = (t: number) => 1 - (1 - t) ** 4;

/** Vòng Quay May Mắn: server chọn ô trúng, overlay chỉ quay sao cho dừng đúng ô đó dưới kim. */
export class LuckyWheelGame implements Game {
  readonly id = 'lucky-wheel';
  private app!: Application;
  private ctx!: GameContext;
  private readonly wheel = new Container();
  private prizes: string[] = [...DEFAULT_WHEEL_PRIZES];
  private readonly queue: Spin[] = [];
  private current: { spin: Spin; from: number; to: number; t: number; phase: 'spin' | 'result' } | null =
    null;
  private status!: Text;
  private queueText!: Text;
  private celebration!: Celebration;
  private spins = 0;
  private lastResult: string | null = null;

  private readonly tick = (t: Ticker) => this.update(t.deltaMS);

  async init(app: Application, ctx: GameContext): Promise<void> {
    this.app = app;
    this.ctx = ctx;
    if (ctx.params.get('transparent') === '0') backdrop(app, ctx.width, ctx.height, 0x1b1236, 0x0d0a1c);
    const title = label('VÒNG QUAY MAY MẮN', 76, '#ffe066');
    title.anchor.set(0.5, 0);
    title.position.set(CX, 120);
    const tip = label('Tặng quà để được quay!', 40);
    tip.anchor.set(0.5, 0);
    tip.position.set(CX, 220);
    this.wheel.position.set(CX, CY);
    const rim = new Graphics()
      .circle(CX, CY, R + 24)
      .fill(0x120a24)
      .circle(CX, CY, R + 14)
      .stroke({ color: 0xffe066, width: 10 });
    const hub = new Graphics().circle(CX, CY, 46).fill(0xffe066).stroke({ color: 0x120a24, width: 8 });
    // Kim chỉ ở đỉnh vòng quay
    const pointer = new Graphics()
      .poly([CX - 42, CY - R - 60, CX + 42, CY - R - 60, CX, CY - R + 40])
      .fill(0xffffff)
      .stroke({ color: 0x120a24, width: 6 });
    this.status = label('', 54);
    this.status.anchor.set(0.5, 0);
    this.status.position.set(CX, CY + R + 70);
    this.queueText = label('', 34, '#d8d2ee');
    this.queueText.anchor.set(0.5, 0);
    this.queueText.position.set(CX, CY + R + 150);
    // Ăn mừng ở dưới vòng quay để không che kim chỉ ở đỉnh.
    this.celebration = new Celebration(app, ctx.width, 1660);
    app.stage.addChild(
      title,
      tip,
      rim,
      this.wheel,
      hub,
      pointer,
      this.status,
      this.queueText,
      this.celebration.root,
    );
    this.drawWheel();
    app.ticker.add(this.tick);
  }

  /** Vẽ lại các ô (chỉ khi danh sách ô đổi). Ô i chiếm góc [i·seg, (i+1)·seg) theo chiều kim đồng hồ từ đỉnh. */
  private drawWheel(): void {
    this.wheel.removeChildren().forEach((c) => c.destroy({ children: true }));
    const n = this.prizes.length;
    const seg = (Math.PI * 2) / n;
    const g = new Graphics();
    for (let i = 0; i < n; i++) {
      const a0 = -Math.PI / 2 + i * seg;
      g.moveTo(0, 0)
        .arc(0, 0, R, a0, a0 + seg)
        .closePath()
        .fill(COLORS[i % COLORS.length]!)
        .stroke({ color: 0x120a24, width: 4 });
    }
    this.wheel.addChild(g);
    this.prizes.forEach((p, i) => {
      const mid = -Math.PI / 2 + (i + 0.5) * seg;
      const t = new Text({
        text: clip(p, 16),
        style: {
          fontFamily: 'system-ui, "Segoe UI", sans-serif',
          fontSize: n > 8 ? 26 : 32,
          fontWeight: '800',
          fill: '#120a24',
        },
      });
      t.anchor.set(1, 0.5);
      t.position.set(Math.cos(mid) * (R - 30), Math.sin(mid) * (R - 30));
      t.rotation = mid;
      this.wheel.addChild(t);
    });
  }

  applySnapshot(_s: RoomSnapshot): void {
    // Vòng quay không giữ trạng thái lâu dài; lượt đang chờ khi reload sẽ không phát lại.
  }

  handle(a: GameAction): void {
    if (a.type !== 'spin') return;
    this.queue.push(a);
    if (this.queue.length > MAX_QUEUE) this.queue.shift();
  }

  private startNext(): void {
    const spin = this.queue.shift();
    if (!spin) return;
    if (spin.prizes.join('\u0000') !== this.prizes.join('\u0000')) {
      this.prizes = [...spin.prizes];
      this.drawWheel();
      this.wheel.rotation = 0;
    }
    const seg = (Math.PI * 2) / this.prizes.length;
    const jitter = (Math.random() - 0.5) * seg * 0.6;
    const theta = (spin.index + 0.5) * seg + jitter; // góc tâm ô trúng, tính từ đỉnh theo chiều kim đồng hồ
    const from = this.wheel.rotation;
    // Ô trúng nằm dưới kim khi rotation ≡ -theta (mod 2π); quay thêm 5 vòng cho hồi hộp.
    const base = Math.ceil(from / (Math.PI * 2)) * Math.PI * 2;
    const to = base + Math.PI * 10 + ((Math.PI * 2 - theta) % (Math.PI * 2));
    this.current = { spin, from, to, t: 0, phase: 'spin' };
    this.status.text = `${clip(spin.user.nickname, 18)} đang quay…`;
    this.spins++;
  }

  private update(dt: number): void {
    if (!this.current) this.startNext();
    const c = this.current;
    if (c) {
      c.t += dt;
      if (c.phase === 'spin') {
        const p = Math.min(1, c.t / SPIN_MS);
        this.wheel.rotation = c.from + (c.to - c.from) * easeOut(p);
        if (p >= 1) {
          const prize = c.spin.prizes[c.spin.index] ?? '';
          this.lastResult = prize;
          this.status.text = `${clip(c.spin.user.nickname, 18)} trúng: ${clip(prize, 20)}`;
          this.celebration.show(clip(prize, 18), clip(c.spin.user.nickname, 24), '#ffe066', RESULT_MS / 1000);
          this.ctx.sound?.gift(100);
          c.phase = 'result';
          c.t = 0;
        }
      } else if (c.t >= RESULT_MS) {
        this.current = null;
        if (!this.queue.length) this.status.text = '';
      }
    }
    const q = this.queue.length ? `Còn ${this.queue.length} lượt quay` : '';
    if (this.queueText.text !== q) this.queueText.text = q;
    this.celebration.update(dt);
  }

  destroy(): void {
    this.app.ticker.remove(this.tick);
    this.app.stage.removeChildren().forEach((ch) => ch.destroy({ children: true }));
  }

  /** Ô đang nằm dưới kim (để kiểm tra kết quả hiển thị khớp kết quả server chọn). */
  private underPointer(): number {
    const n = this.prizes.length;
    const seg = (Math.PI * 2) / n;
    const local = ((-this.wheel.rotation % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    return Math.floor(local / seg) % n;
  }

  debugState(): Record<string, unknown> {
    return {
      spins: this.spins,
      queue: this.queue.length,
      spinning: this.current?.phase === 'spin',
      lastResult: this.lastResult,
      lastIndex: this.current?.phase === 'result' ? this.current.spin.index : null,
      underPointer: this.underPointer(),
      prizes: this.prizes.length,
    };
  }
}

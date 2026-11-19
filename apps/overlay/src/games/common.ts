import { Container, Graphics, Text, type Application, type TextStyleOptions } from 'pixi.js';
import { Fireworks } from './dance-floor/fireworks';

export const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';

export function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

/** Chữ có viền tối để đọc được trên mọi nền (kể cả khi chồng lên camera). */
export function label(text: string, size: number, fill = '#ffffff', extra: TextStyleOptions = {}): Text {
  return new Text({
    text,
    style: {
      fontFamily: FONT,
      fontSize: size,
      fontWeight: '800',
      fill,
      stroke: { color: '#120a24', width: Math.max(4, Math.round(size / 7)) },
      ...extra,
    },
  });
}

/** Nền đơn giản cho game có nền (bỏ qua khi ?transparent=1). */
export function backdrop(
  app: Application,
  width: number,
  height: number,
  top: number,
  bottom: number,
): Graphics {
  const g = new Graphics();
  const bands = 16;
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    const mix = (a: number, b: number, s: number) =>
      Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
    const c = (mix(top, bottom, 16) << 16) | (mix(top, bottom, 8) << 8) | mix(top, bottom, 0);
    g.rect(0, (height * i) / bands, width, height / bands + 1).fill(c);
  }
  app.stage.addChild(g);
  return g;
}

/**
 * Hiệu ứng ăn mừng khi thắng vòng: banner lớn + pháo hoa (dùng lại hệ hạt của Sàn Nhảy LIVE).
 * Gọi update(dt) mỗi khung; show() để bật trong `seconds` giây.
 */
export class Celebration {
  readonly root = new Container();
  private readonly fireworks: Fireworks;
  private readonly title: Text;
  private readonly sub: Text;
  private left = 0;
  private nextBurst = 0;

  constructor(
    app: Application,
    private readonly width: number,
    private readonly y: number,
  ) {
    const dot = new Graphics()
      .circle(0, 0, 10)
      .fill({ color: 0xffffff, alpha: 0.35 })
      .circle(0, 0, 5)
      .fill(0xffffff);
    const tex = app.renderer.generateTexture({ target: dot, resolution: 1, antialias: true });
    dot.destroy();
    this.fireworks = new Fireworks(tex);
    this.title = label('', 110);
    this.sub = label('', 52, '#ffe066');
    this.title.anchor.set(0.5);
    this.sub.anchor.set(0.5);
    this.title.position.set(width / 2, y);
    this.sub.position.set(width / 2, y + 110);
    this.root.addChild(this.fireworks.container, this.title, this.sub);
    this.title.visible = this.sub.visible = false;
  }

  show(title: string, sub: string, color: string, seconds = 4): void {
    this.title.text = clip(title, 18);
    this.title.style.fill = color;
    this.sub.text = clip(sub, 34);
    this.title.visible = this.sub.visible = true;
    this.left = seconds * 1000;
    this.nextBurst = 0;
  }

  get active(): boolean {
    return this.left > 0;
  }

  update(dt: number): void {
    this.fireworks.update(dt);
    if (this.left <= 0) return;
    this.left -= dt;
    this.nextBurst -= dt;
    if (this.nextBurst <= 0) {
      this.nextBurst = 350;
      this.fireworks.launch(120 + Math.random() * (this.width - 240), this.y + 700, 3 + Math.random() * 1.5);
    }
    this.title.scale.set(1 + 0.05 * Math.sin(this.left / 90));
    if (this.left <= 0) this.title.visible = this.sub.visible = false;
  }
}

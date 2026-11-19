import { Particle, ParticleContainer, type Texture } from 'pixi.js';

/** Đủ cho ~20 pháo hoa cỡ vừa cùng lúc; ParticleContainer tải toàn bộ pool lên GPU mỗi khung nên không để thừa. */
const MAX_PARTICLES = 4000;
const MAX_ROCKETS = 40;
const GRAVITY = 420; // px/s²

interface Slot {
  p: Particle;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  drag: number;
}

interface Rocket {
  x: number;
  y: number;
  vy: number;
  targetY: number;
  scale: number;
  hue: number;
}

function hsv(h: number, s = 1, v = 1): number {
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return (Math.round(f(5) * 255) << 16) | (Math.round(f(3) * 255) << 8) | Math.round(f(1) * 255);
}

/**
 * Pháo hoa bằng ParticleContainer + object pooling: tạo sẵn MAX_PARTICLES hạt một lần,
 * hạt rảnh có alpha = 0; không cấp phát bộ nhớ trong vòng lặp khung hình.
 */
export class Fireworks {
  readonly container: ParticleContainer;
  private readonly slots: Slot[] = [];
  private readonly free: number[] = [];
  private readonly rockets: Rocket[] = [];
  bursts = 0;

  constructor(texture: Texture) {
    this.container = new ParticleContainer({
      texture,
      dynamicProperties: { position: true, color: true, vertex: true, rotation: false, uvs: false },
    });
    this.container.blendMode = 'add';
    for (let i = 0; i < MAX_PARTICLES; i++) {
      // Hạt rảnh có kích thước 0 → GPU không tô điểm ảnh nào cho nó (alpha 0 vẫn tốn fill-rate).
      const p = new Particle({ texture, anchorX: 0.5, anchorY: 0.5, alpha: 0, scaleX: 0, scaleY: 0 });
      this.container.addParticle(p);
      this.slots.push({ p, vx: 0, vy: 0, life: 0, maxLife: 1, drag: 0 });
      this.free.push(i);
    }
  }

  get activeParticles(): number {
    return MAX_PARTICLES - this.free.length;
  }

  get activeRockets(): number {
    return this.rockets.length;
  }

  /** Bắn pháo hoa từ (x, y) — thường là đầu nhân vật người tặng. scale 1..5 theo kim cương. */
  launch(x: number, y: number, scale: number): void {
    if (this.rockets.length >= MAX_ROCKETS) this.rockets.shift();
    const rise = 260 + scale * 90 + Math.random() * 120;
    this.rockets.push({ x, y, vy: -900, targetY: Math.max(200, y - rise), scale, hue: Math.random() });
  }

  private spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    color: number,
    size: number,
    drag: number,
  ): void {
    const i = this.free.pop();
    if (i === undefined) return; // hết hạt: bỏ qua thay vì cấp phát thêm
    const s = this.slots[i]!;
    s.p.x = x;
    s.p.y = y;
    s.p.tint = color;
    s.p.alpha = 1;
    s.p.scaleX = s.p.scaleY = size;
    s.vx = vx;
    s.vy = vy;
    s.life = s.maxLife = life;
    s.drag = drag;
  }

  private burst(r: Rocket): void {
    this.bursts++;
    const n = Math.min(260, Math.round(50 + 45 * r.scale));
    const speed = 260 + 70 * r.scale;
    const c1 = hsv(r.hue);
    const c2 = hsv((r.hue + 0.15) % 1, 0.6);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + Math.random() * 0.2;
      const v = speed * (0.55 + Math.random() * 0.45);
      const life = 1.1 + Math.random() * 0.8;
      this.spawn(
        r.x,
        r.y,
        Math.cos(a) * v,
        Math.sin(a) * v,
        life,
        k % 3 ? c1 : c2,
        0.8 + r.scale * 0.15,
        1.6,
      );
    }
  }

  update(dtMs: number): void {
    const dt = Math.min(0.05, dtMs / 1000);
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i]!;
      r.y += r.vy * dt;
      this.spawn(r.x + (Math.random() - 0.5) * 6, r.y + 10, 0, 60, 0.35, 0xfff0c0, 0.6, 0);
      if (r.y <= r.targetY) {
        this.burst(r);
        this.rockets.splice(i, 1);
      }
    }
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const s = this.slots[i]!;
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.p.alpha = 0;
        s.p.scaleX = s.p.scaleY = 0;
        this.free.push(i);
        continue;
      }
      const damp = 1 - s.drag * dt;
      s.vx *= damp;
      s.vy = s.vy * damp + GRAVITY * dt * 0.5;
      s.p.x += s.vx * dt;
      s.p.y += s.vy * dt;
      s.p.alpha = Math.min(1, (s.life / s.maxLife) * 1.6);
    }
  }
}

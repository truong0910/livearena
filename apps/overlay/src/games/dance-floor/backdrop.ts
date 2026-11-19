import { Container, Graphics, Sprite } from 'pixi.js';
import type { Art } from './art';

const FLOOR_TOP = 820;
const BEAM_COLORS = [0xff2d95, 0x4dd4ff, 0xffe066, 0x7cff6b, 0xb388ff];

/** Nền sân khấu: phông, sàn ô vuông phối cảnh và các luồng đèn quét. */
export class Backdrop {
  readonly back = new Container();
  readonly beams = new Container();
  private readonly floor = new Graphics();
  private readonly beamSprites: Sprite[] = [];

  constructor(art: Art, width: number, height: number, transparent: boolean) {
    if (!transparent) {
      const bg = new Graphics();
      const bands = 24;
      for (let i = 0; i < bands; i++) {
        const t = i / bands;
        const c = (Math.round(20 + t * 30) << 16) | (Math.round(8 + t * 6) << 8) | Math.round(40 + t * 40);
        bg.rect(0, (height * i) / bands, width, height / bands + 1).fill(c);
      }
      this.back.addChild(bg);
      this.drawFloor(width, height);
      this.back.addChild(this.floor);
    }
    for (let i = 0; i < BEAM_COLORS.length; i++) {
      const b = new Sprite(art.beam);
      b.anchor.set(0.5, 0);
      b.position.set(((i + 0.5) / BEAM_COLORS.length) * width, -20);
      b.tint = BEAM_COLORS[i]!;
      b.blendMode = 'add';
      b.alpha = transparent ? 0.35 : 0.8;
      this.beamSprites.push(b);
      this.beams.addChild(b);
    }
  }

  private drawFloor(width: number, height: number): void {
    const rows = 9;
    const cols = 8;
    const depth = height - FLOOR_TOP;
    const shrink = (y: number) => 0.55 + (0.45 * (y - FLOOR_TOP)) / depth;
    const xs = (y: number, k: number) => width / 2 + (k / cols - 0.5) * width * 1.3 * shrink(y);
    for (let r = 0; r < rows; r++) {
      const y0 = FLOOR_TOP + depth * (r / rows) ** 1.25;
      const y1 = FLOOR_TOP + depth * ((r + 1) / rows) ** 1.25;
      for (let c = 0; c < cols; c++) {
        const on = (r + c) % 2 === 0;
        this.floor
          .poly([xs(y0, c), y0, xs(y0, c + 1), y0, xs(y1, c + 1), y1, xs(y1, c), y1])
          .fill({ color: on ? 0x5b2a86 : 0x2a1450, alpha: 0.95 });
      }
    }
  }

  update(timeSec: number, boom: boolean): void {
    const speed = boom ? 3 : 1;
    for (let i = 0; i < this.beamSprites.length; i++) {
      const b = this.beamSprites[i]!;
      b.rotation = Math.sin(timeSec * 0.8 * speed + i * 1.3) * 0.45;
      b.tint = boom ? BEAM_COLORS[(Math.floor(timeSec * 6) + i) % BEAM_COLORS.length]! : BEAM_COLORS[i]!;
    }
    if (this.floor.parent) this.floor.tint = boom && Math.floor(timeSec * 4) % 2 ? 0xffaacc : 0xffffff;
  }
}

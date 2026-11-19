import { Container, Graphics, Rectangle, Sprite, Texture, type Renderer } from 'pixi.js';

/** Bảng màu nhân vật (tự chọn, không dùng tài sản có bản quyền). */
export const PALETTE = [
  0xff4d6d, 0x4dd4ff, 0xffd166, 0x06d6a0, 0xb388ff, 0xff9f1c, 0xf72585, 0x90e0ef,
] as const;
const SKINS = [0xf9d3b4, 0xe8b48a, 0xc68863, 0x8d5a3b] as const;

export interface Art {
  torso: Texture[];
  arm: Texture[];
  leg: Texture[];
  face: Texture[];
  star: Texture;
  crown: Texture;
  particle: Texture;
  shadow: Texture;
  beam: Texture;
  glow: Texture;
  roundAvatar(tex: Texture): Texture;
}

function shade(color: number, f: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((color >> 8) & 255) * f));
  const b = Math.min(255, Math.round((color & 255) * f));
  return (r << 16) | (g << 8) | b;
}

const ATLAS_WIDTH = 2048;
const PAD = 2;

/**
 * Xếp mọi hình vẽ vào MỘT texture atlas. Mọi sprite của 150 nhân vật dùng chung một nguồn texture
 * nên Pixi gộp được thành rất ít draw call (trước đây mỗi phần là một texture riêng → batch bị cắt liên tục).
 */
class AtlasBuilder {
  private readonly root = new Container();
  private readonly frames: Rectangle[] = [];
  private x = 0;
  private y = 0;
  private rowH = 0;

  add(item: Container): number {
    const b = item.getLocalBounds();
    const w = Math.ceil(b.width);
    const h = Math.ceil(b.height);
    if (this.x + w + PAD * 2 > ATLAS_WIDTH) {
      this.x = 0;
      this.y += this.rowH;
      this.rowH = 0;
    }
    const fx = this.x + PAD;
    const fy = this.y + PAD;
    item.position.set(fx - b.x, fy - b.y);
    this.root.addChild(item);
    this.frames.push(new Rectangle(fx, fy, w, h));
    this.x += w + PAD * 2;
    this.rowH = Math.max(this.rowH, h + PAD * 2);
    return this.frames.length - 1;
  }

  build(renderer: Renderer): Texture[] {
    const height = Math.ceil(this.y + this.rowH);
    const atlas = renderer.generateTexture({
      target: this.root,
      frame: new Rectangle(0, 0, ATLAS_WIDTH, height),
      resolution: 1,
      antialias: true,
    });
    this.root.destroy({ children: true });
    return this.frames.map((frame) => new Texture({ source: atlas.source, frame }));
  }
}

/** Vẽ toàn bộ đồ họa bằng Pixi Graphics một lần lúc khởi động rồi nướng vào atlas. */
export function createArt(renderer: Renderer): Art {
  const atlas = new AtlasBuilder();
  const torso = PALETTE.map((c) =>
    atlas.add(
      new Graphics()
        .roundRect(-32, -46, 64, 92, 24)
        .fill(c)
        .roundRect(-32, 18, 64, 12, 4)
        .fill(shade(c, 0.6))
        .circle(0, -20, 7)
        .fill({ color: 0xffffff, alpha: 0.7 }),
    ),
  );
  const arm = PALETTE.map((c) =>
    atlas.add(
      new Graphics().roundRect(-9, 0, 18, 64, 9).fill(shade(c, 0.85)).circle(0, 60, 11).fill(SKINS[0]),
    ),
  );
  const leg = PALETTE.map((c) =>
    atlas.add(
      new Graphics()
        .roundRect(-11, 0, 22, 72, 10)
        .fill(shade(c, 0.45))
        .roundRect(-13, 62, 30, 14, 7)
        .fill(0x222222),
    ),
  );
  const face = PALETTE.map((_, i) =>
    atlas.add(
      new Graphics()
        .circle(0, 0, 48)
        .fill(SKINS[i % SKINS.length]!)
        .circle(-16, -6, 6)
        .fill(0x222222)
        .circle(16, -6, 6)
        .fill(0x222222)
        .arc(0, 8, 18, 0.2, Math.PI - 0.2)
        .stroke({ color: 0x222222, width: 5 }),
    ),
  );
  const star = atlas.add(
    new Graphics().star(0, 0, 5, 26, 12).fill(0xffd700).stroke({ color: 0xffffff, width: 3 }),
  );
  const crown = atlas.add(
    new Graphics()
      .poly([-34, 18, -40, -18, -18, 2, 0, -26, 18, 2, 40, -18, 34, 18])
      .fill(0xffffff)
      .circle(-40, -20, 6)
      .circle(0, -28, 6)
      .circle(40, -20, 6)
      .fill(0xffffff),
  );
  const particle = atlas.add(
    new Graphics().circle(0, 0, 10).fill({ color: 0xffffff, alpha: 0.35 }).circle(0, 0, 5).fill(0xffffff),
  );
  const shadow = atlas.add(new Graphics().ellipse(0, 0, 48, 14).fill({ color: 0x000000, alpha: 0.35 }));
  const beam = atlas.add(
    new Graphics().poly([-20, 0, 20, 0, 220, 1500, -220, 1500]).fill({ color: 0xffffff, alpha: 0.12 }),
  );
  const glowG = new Graphics();
  for (let r = 160; r > 0; r -= 16) glowG.ellipse(0, 0, r, r * 0.35).fill({ color: 0xffffff, alpha: 0.06 });
  const glow = atlas.add(glowG);

  const t = atlas.build(renderer);
  const pick = (ids: number[]) => ids.map((i) => t[i]!);

  return {
    torso: pick(torso),
    arm: pick(arm),
    leg: pick(leg),
    face: pick(face),
    star: t[star]!,
    crown: t[crown]!,
    particle: t[particle]!,
    shadow: t[shadow]!,
    beam: t[beam]!,
    glow: t[glow]!,
    roundAvatar(tex: Texture): Texture {
      const c = new Container();
      const s = new Sprite(tex);
      s.width = s.height = 96;
      const mask = new Graphics().circle(48, 48, 48).fill(0xffffff);
      s.mask = mask;
      c.addChild(s, mask, new Graphics().circle(48, 48, 46).stroke({ color: 0xffffff, width: 4 }));
      const out = renderer.generateTexture({ target: c, resolution: 1, antialias: true });
      c.destroy({ children: true });
      return out;
    },
  };
}

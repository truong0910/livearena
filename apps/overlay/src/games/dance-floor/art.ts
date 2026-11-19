import { Container, Graphics, Sprite, type Renderer, type Texture } from 'pixi.js';

/** Bảng màu nhân vật (tự chọn, không dùng tài sản có bản quyền). */
export const PALETTE = [0xff4d6d, 0x4dd4ff, 0xffd166, 0x06d6a0, 0xb388ff, 0xff9f1c, 0xf72585, 0x90e0ef] as const;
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

/**
 * Vẽ toàn bộ đồ họa bằng Pixi Graphics rồi "nướng" thành texture một lần
 * (mỗi nhân vật chỉ còn là vài Sprite → batch tốt, giữ 60fps với 150 nhân vật).
 */
export function createArt(renderer: Renderer): Art {
  const bake = (target: Container): Texture => {
    const t = renderer.generateTexture({ target, resolution: 1, antialias: true });
    target.destroy({ children: true });
    return t;
  };

  const torso = PALETTE.map((c) =>
    bake(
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
    bake(new Graphics().roundRect(-9, 0, 18, 64, 9).fill(shade(c, 0.85)).circle(0, 60, 11).fill(SKINS[0])),
  );
  const leg = PALETTE.map((c) =>
    bake(new Graphics().roundRect(-11, 0, 22, 72, 10).fill(shade(c, 0.45)).roundRect(-13, 62, 30, 14, 7).fill(0x222222)),
  );
  const face = PALETTE.map((_, i) => {
    const skin = SKINS[i % SKINS.length]!;
    return bake(
      new Graphics()
        .circle(0, 0, 48)
        .fill(skin)
        .circle(-16, -6, 6)
        .fill(0x222222)
        .circle(16, -6, 6)
        .fill(0x222222)
        .arc(0, 8, 18, 0.2, Math.PI - 0.2)
        .stroke({ color: 0x222222, width: 5 }),
    );
  });
  const star = bake(new Graphics().star(0, 0, 5, 26, 12).fill(0xffd700).stroke({ color: 0xffffff, width: 3 }));
  const crown = bake(
    new Graphics()
      .poly([-34, 18, -40, -18, -18, 2, 0, -26, 18, 2, 40, -18, 34, 18])
      .fill(0xffffff)
      .circle(-40, -20, 6)
      .circle(0, -28, 6)
      .circle(40, -20, 6)
      .fill(0xffffff),
  );
  const particle = bake(
    new Graphics().circle(0, 0, 10).fill({ color: 0xffffff, alpha: 0.35 }).circle(0, 0, 5).fill(0xffffff),
  );
  const shadow = bake(new Graphics().ellipse(0, 0, 48, 14).fill({ color: 0x000000, alpha: 0.35 }));
  const beam = bake(new Graphics().poly([-20, 0, 20, 0, 220, 1500, -220, 1500]).fill({ color: 0xffffff, alpha: 0.12 }));
  const glowG = new Graphics();
  for (let r = 160; r > 0; r -= 16) glowG.ellipse(0, 0, r, r * 0.35).fill({ color: 0xffffff, alpha: 0.06 });
  const glow = bake(glowG);

  return {
    torso,
    arm,
    leg,
    face,
    star,
    crown,
    particle,
    shadow,
    beam,
    glow,
    roundAvatar(tex: Texture): Texture {
      const c = new Container();
      const s = new Sprite(tex);
      s.width = s.height = 96;
      const mask = new Graphics().circle(48, 48, 48).fill(0xffffff);
      s.mask = mask;
      c.addChild(s, mask, new Graphics().circle(48, 48, 46).stroke({ color: 0xffffff, width: 4 }));
      return bake(c);
    },
  };
}

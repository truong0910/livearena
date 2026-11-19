import { BitmapText, Container, Sprite, type Texture } from 'pixi.js';
import type { DanceStyle, LiveUser } from '@livearena/shared';
import type { Art } from './art';

const CROWN_TINTS = [0xffd700, 0xd9d9e6, 0xcd7f32] as const;

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

/** Một nhân vật trên sàn: thân bằng sprite nướng sẵn, đầu là avatar tròn, tên bên dưới. */
export class Dancer {
  readonly root = new Container();
  private readonly body = new Container();
  private readonly head: Sprite;
  private readonly armL: Sprite;
  private readonly armR: Sprite;
  private readonly legL: Sprite;
  private readonly legR: Sprite;
  private readonly star: Sprite;
  private readonly crown: Sprite;
  private readonly phase = Math.random() * Math.PI * 2;
  private readonly tempo = 0.85 + Math.random() * 0.3;
  private style: DanceStyle | null = null;
  private styleLeft = 0;
  private styleTotal = 1;
  private appear = 0;
  private leaving = false;
  lastActive: number;

  constructor(
    public user: LiveUser,
    art: Art,
    x: number,
    y: number,
    lastActive: number,
    animateIn: boolean,
  ) {
    const ci =
      Math.abs([...user.id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7)) % art.torso.length;
    this.lastActive = lastActive;
    const shadow = new Sprite(art.shadow);
    shadow.anchor.set(0.5);
    this.legL = new Sprite(art.leg[ci]!);
    this.legR = new Sprite(art.leg[ci]!);
    for (const [leg, lx] of [
      [this.legL, -14],
      [this.legR, 14],
    ] as const) {
      leg.anchor.set(0.5, 0);
      leg.position.set(lx, -76);
    }
    const torso = new Sprite(art.torso[ci]!);
    torso.anchor.set(0.5);
    torso.position.set(0, -118);
    this.armL = new Sprite(art.arm[ci]!);
    this.armR = new Sprite(art.arm[ci]!);
    this.armL.anchor.set(0.5, 0);
    this.armR.anchor.set(0.5, 0);
    this.armL.position.set(-36, -152);
    this.armR.position.set(36, -152);
    this.head = new Sprite(art.face[ci]!);
    this.head.anchor.set(0.5);
    this.head.position.set(0, -210);
    this.star = new Sprite(art.star);
    this.star.anchor.set(0.5);
    this.star.position.set(46, -262);
    this.star.visible = false;
    this.crown = new Sprite(art.crown);
    this.crown.anchor.set(0.5);
    this.crown.position.set(0, -272);
    this.crown.visible = false;
    this.body.addChild(this.legL, this.legR, this.armL, this.armR, torso, this.head, this.crown, this.star);
    // BitmapText: mọi tên dùng chung một atlas phông chữ (sinh glyph theo nhu cầu, kể cả tiếng Việt)
    // thay vì mỗi tên một texture riêng → không cắt batch.
    const name = new BitmapText({
      text: clip(user.nickname, 14),
      style: {
        fontFamily: 'system-ui, "Segoe UI", sans-serif',
        fontSize: 26,
        fontWeight: '700',
        fill: '#ffffff',
        stroke: { color: '#000000', width: 6 },
      },
    });
    name.anchor.set(0.5, 0);
    name.position.set(0, 14);
    this.root.addChild(shadow, this.body, name);
    this.root.position.set(x, y);
    this.root.zIndex = y;
    // Phối cảnh: càng xa (y nhỏ) càng nhỏ.
    this.root.scale.set(0.62 + (0.5 * (y - 880)) / 900);
    this.appear = animateIn ? 0 : 1;
    this.body.scale.set(this.appear);
  }

  setAvatar(tex: Texture): void {
    if (this.root.destroyed) return;
    this.head.texture = tex;
    this.head.width = this.head.height = 96;
  }

  setBadge(fan: boolean): void {
    this.star.visible = fan;
  }

  /** rank 0..2 = vàng/bạc/đồng, null = không có vương miện. */
  setCrown(rank: number | null): void {
    this.crown.visible = rank !== null;
    if (rank !== null) this.crown.tint = CROWN_TINTS[rank] ?? 0xffffff;
  }

  dance(style: DanceStyle, seconds: number): void {
    this.style = style;
    this.styleLeft = this.styleTotal = seconds * 1000;
  }

  leave(): void {
    this.leaving = true;
  }

  /** Cập nhật hoạt ảnh; trả về false khi đã mờ hẳn và cần bị xóa. */
  update(dtMs: number, timeSec: number, speed: number, idleAlpha: number): boolean {
    if (this.appear < 1) {
      this.appear = Math.min(1, this.appear + dtMs / 300);
      const s = 1 - (1 - this.appear) ** 3;
      this.body.scale.set(s * (1 + 0.2 * Math.sin(this.appear * Math.PI)));
    }
    if (this.leaving) {
      this.root.alpha -= dtMs / 1500;
      if (this.root.alpha <= 0) return false;
    } else {
      this.root.alpha += (idleAlpha - this.root.alpha) * Math.min(1, dtMs / 500);
    }

    const beat = timeSec * Math.PI * 2 * 1.6 * this.tempo * speed + this.phase;
    const s = Math.sin(beat);
    this.body.x = 0;
    this.body.rotation = Math.sin(beat / 2) * 0.08;
    this.body.y = -Math.abs(s) * 10;
    this.armL.rotation = 0.5 + s * 0.45;
    this.armR.rotation = -0.5 - s * 0.45;
    this.legL.rotation = s * 0.12;
    this.legR.rotation = -s * 0.12;
    if (this.appear >= 1) this.body.scale.x = 1;

    if (this.style && this.styleLeft > 0) {
      this.styleLeft -= dtMs;
      const p = 1 - this.styleLeft / this.styleTotal;
      switch (this.style) {
        case 'spin':
          this.body.scale.x = Math.cos(p * Math.PI * 6);
          this.armL.rotation = 2.4;
          this.armR.rotation = -2.4;
          break;
        case 'jump':
          this.body.y = -Math.abs(Math.sin(p * Math.PI * 5)) * 130;
          this.armL.rotation = 2.8;
          this.armR.rotation = -2.8;
          break;
        case 'wave':
          this.armL.rotation = 2.6 + Math.sin(beat * 2) * 0.5;
          this.armR.rotation = -2.6 + Math.sin(beat * 2) * 0.5;
          break;
        case 'shuffle':
          this.body.x = Math.sin(beat * 2) * 34;
          this.legL.rotation = Math.sin(beat * 2) * 0.5;
          this.legR.rotation = -Math.sin(beat * 2) * 0.5;
          break;
      }
      if (this.styleLeft <= 0) this.style = null;
    }
    return true;
  }

  /** Vị trí đầu nhân vật trong hệ tọa độ của layer cha. */
  headPosition(): { x: number; y: number } {
    const k = this.root.scale.y;
    return { x: this.root.x, y: this.root.y - 210 * k };
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}

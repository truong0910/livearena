import { Container, Graphics, Text } from 'pixi.js';
import type { TopEntry } from '@livearena/shared';

const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';
const TIPS = ['Bình luận để lên sàn', 'Gõ !nhay để nhảy', 'Thả tim để BÙNG NỔ', 'Tặng quà để bắn pháo hoa'];
const MEDALS = [0xffd700, 0xd9d9e6, 0xcd7f32];

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

const style = (size: number, fill = '#ffffff') => ({
  fontFamily: FONT,
  fontSize: size,
  fontWeight: '800' as const,
  fill,
  stroke: { color: '#1a0b2e', width: 8 },
});

/** Lớp giao diện cố định (không bị zoom): banner, thanh năng lượng, top 3, banner spotlight. */
export class Hud {
  readonly root = new Container();
  private readonly tip: Text;
  private tipIndex = 0;
  private tipTimer = 0;
  private readonly bar = new Graphics();
  private energyShown = -1;
  private energy = 0;
  private energyMax = 1;
  private readonly boomText: Text;
  private boomLeft = 0;
  private readonly topRows: Text[] = [];
  private readonly topPanel = new Container();
  private readonly spot = new Container();
  private readonly spotText: Text;

  constructor(private readonly width: number) {
    // Banner xoay vòng
    const pill = new Graphics().roundRect(90, 36, width - 180, 84, 42).fill({ color: 0x1a0b2e, alpha: 0.75 });
    this.tip = new Text({ text: TIPS[0]!, style: style(40) });
    this.tip.anchor.set(0.5);
    this.tip.position.set(width / 2, 78);
    // Thanh năng lượng
    const energyLabel = new Text({ text: 'NĂNG LƯỢNG SÀN', style: style(30, '#ffe066') });
    energyLabel.position.set(90, 136);
    this.boomText = new Text({
      text: 'BÙNG NỔ!',
      style: { ...style(150), stroke: { color: '#ff2d95', width: 16 } },
    });
    this.boomText.anchor.set(0.5);
    this.boomText.position.set(width / 2, 560);
    this.boomText.visible = false;
    // Top 3
    this.topPanel.position.set(60, 250);
    const title = new Text({ text: 'TOP QUÀ', style: style(30, '#ffd700') });
    title.position.set(20, 12);
    this.topPanel.addChild(
      new Graphics().roundRect(0, 0, 440, 210, 24).fill({ color: 0x1a0b2e, alpha: 0.7 }),
      title,
    );
    for (let i = 0; i < 3; i++) {
      const dot = new Graphics().circle(36, 78 + i * 50, 16).fill(MEDALS[i]!);
      const row = new Text({ text: '', style: { ...style(28), stroke: { color: '#000000', width: 5 } } });
      row.position.set(62, 60 + i * 50);
      this.topRows.push(row);
      this.topPanel.addChild(dot, row);
    }
    this.topPanel.visible = false;
    // Banner spotlight
    this.spot.position.set(width / 2, 1560);
    this.spotText = new Text({ text: '', style: style(52) });
    this.spotText.anchor.set(0.5);
    this.spot.addChild(
      new Graphics().roundRect(-470, -70, 940, 140, 70).fill({ color: 0xff2d95, alpha: 0.85 }),
      this.spotText,
    );
    this.spot.visible = false;
    this.root.addChild(pill, this.tip, energyLabel, this.bar, this.topPanel, this.spot, this.boomText);
  }

  setEnergy(value: number, max: number): void {
    this.energy = value;
    this.energyMax = Math.max(1, max);
  }

  get energyValue(): number {
    return this.energy;
  }

  boom(seconds: number): void {
    this.boomLeft = seconds * 1000;
  }

  get booming(): boolean {
    return this.boomLeft > 0;
  }

  /**
   * Gom cập nhật top 3: mỗi lần đổi chữ là một lần vẽ lại canvas + tải texture lên GPU,
   * nên một loạt quà liên tiếp chỉ vẽ lại tối đa mỗi 400ms và chỉ dòng nào thực sự đổi.
   */
  setTop(entries: TopEntry[]): void {
    this.pendingTop = entries;
  }

  private pendingTop: TopEntry[] | null = null;
  private topCooldown = 0;

  private flushTop(dtMs: number): void {
    this.topCooldown -= dtMs;
    if (!this.pendingTop || this.topCooldown > 0) return;
    const entries = this.pendingTop;
    this.pendingTop = null;
    this.topCooldown = 400;
    this.topPanel.visible = entries.length > 0;
    for (let i = 0; i < 3; i++) {
      const e = entries[i];
      const text = e ? `${clip(e.user.nickname, 14)}  ◆ ${e.diamonds.toLocaleString('vi-VN')}` : '';
      if (this.topRows[i]!.text !== text) this.topRows[i]!.text = text;
    }
  }

  showSpotlight(text: string | null): void {
    this.spot.visible = text !== null;
    if (text) this.spotText.text = clip(text, 34);
  }

  update(dtMs: number, timeSec: number): void {
    this.flushTop(dtMs);
    this.tipTimer += dtMs;
    if (this.tipTimer > 4000) {
      this.tipTimer = 0;
      this.tipIndex = (this.tipIndex + 1) % TIPS.length;
      this.tip.text = TIPS[this.tipIndex]!;
    }
    this.tip.alpha = Math.max(0, Math.min(1, this.tipTimer / 300, (4000 - this.tipTimer) / 300));

    const target = this.energy / this.energyMax;
    if (Math.abs(target - this.energyShown) > 0.001 || this.boomLeft > 0) {
      this.energyShown =
        this.energyShown < 0
          ? target
          : this.energyShown + (target - this.energyShown) * Math.min(1, dtMs / 150);
      const w = this.width - 180;
      const color = this.boomLeft > 0 ? (Math.floor(timeSec * 8) % 2 ? 0xff2d95 : 0xffe066) : 0xff4d6d;
      this.bar
        .clear()
        .roundRect(90, 184, w, 40, 20)
        .fill({ color: 0x000000, alpha: 0.45 })
        .roundRect(90, 184, Math.max(40, w * this.energyShown), 40, 20)
        .fill(color);
    }

    if (this.boomLeft > 0) {
      this.boomLeft -= dtMs;
      this.boomText.visible = this.boomLeft > 0;
      this.boomText.scale.set(1 + 0.08 * Math.sin(timeSec * 12));
      this.boomText.rotation = 0.05 * Math.sin(timeSec * 7);
    }
  }
}

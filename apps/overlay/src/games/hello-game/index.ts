import { Text, type Application, type Ticker } from 'pixi.js';
import type { GameAction, RoomSnapshot } from '@livearena/shared';
import type { Game, GameContext } from '../../types';

/** Game mẫu tối giản: chào người vừa bình luận. Dùng làm khung khi viết game mới. */
export class HelloGame implements Game {
  readonly id = 'hello-game';
  private app!: Application;
  private label!: Text;
  private greetings = 0;
  private pulse = 0;

  private readonly tick = (t: Ticker) => {
    if (this.pulse <= 0) return;
    this.pulse = Math.max(0, this.pulse - t.deltaMS / 400);
    this.label.scale.set(1 + 0.3 * this.pulse);
  };

  async init(app: Application, ctx: GameContext): Promise<void> {
    this.app = app;
    this.label = new Text({
      text: 'Bình luận để được chào!',
      style: {
        fontFamily: 'system-ui, sans-serif',
        fontSize: 64,
        fontWeight: '800',
        fill: '#ffffff',
        stroke: { color: '#7c3aed', width: 10 },
      },
    });
    this.label.anchor.set(0.5);
    this.label.position.set(ctx.width / 2, ctx.height / 2);
    app.stage.addChild(this.label);
    app.ticker.add(this.tick);
  }

  applySnapshot(s: RoomSnapshot): void {
    if (s.players.length) this.show(`${s.players.length} người đang ở đây 👋`);
  }

  handle(action: GameAction): void {
    if (action.type !== 'joinFloor') return;
    this.greetings++;
    // Pixi Text vẽ chữ lên canvas, không phải HTML → nickname chứa <script> chỉ là chữ.
    this.show(`Xin chào, ${action.user.nickname}!`);
  }

  private show(text: string): void {
    this.label.text = text;
    this.pulse = 1;
  }

  destroy(): void {
    this.app.ticker.remove(this.tick);
    this.label.destroy();
  }

  debugState(): Record<string, unknown> {
    return { greetings: this.greetings, text: this.label.text };
  }
}

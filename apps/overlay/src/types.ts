import type { Application } from 'pixi.js';
import type { GameAction, OverlayConfig, RoomSnapshot } from '@livearena/shared';
import type { AvatarCache } from './avatars';
import type { SoundFx } from './sound';

export const WIDTH = 1080;
export const HEIGHT = 1920;

export interface GameContext {
  width: number;
  height: number;
  params: URLSearchParams;
  debug: boolean;
  /** Cấu hình từ server (maxPlayers, idleTimeout...). Có thể null trước khi server gửi. */
  config: OverlayConfig | null;
  avatars: AvatarCache;
  /** null khi âm thanh tắt (mặc định; bật bằng ?sound=1). */
  sound: SoundFx | null;
}

/** Interface mọi game phải implement (xem README – "Viết game mới"). */
export interface Game {
  readonly id: string;
  init(app: Application, ctx: GameContext): Promise<void>;
  /** Dựng lại toàn bộ trạng thái từ snapshot server gửi khi (re)connect. */
  applySnapshot(s: RoomSnapshot): void;
  handle(action: GameAction): void;
  destroy(): void;
  onConfig?(config: OverlayConfig): void;
  /** Trạng thái rút gọn cho window.__LA_DEBUG__ (khi ?debug=1). */
  debugState?(): Record<string, unknown>;
}

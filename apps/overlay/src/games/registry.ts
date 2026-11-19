import type { Game } from '../types';

/**
 * Registry phần hiển thị của game. Thêm game mới: tạo thư mục games/<id>/,
 * khai báo manifest (luật mặc định) trong packages/shared/src/games.ts và thêm một dòng ở đây.
 */
export const GAME_REGISTRY: Record<string, () => Promise<Game>> = {
  'dance-floor': () => import('./dance-floor').then((m) => new m.DanceFloorGame()),
  alerts: () => import('./alerts').then((m) => new m.AlertsGame()),
  'hello-game': () => import('./hello-game').then((m) => new m.HelloGame()),
};

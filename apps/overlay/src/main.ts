// Pixi v8 chỉ tự nạp phần lõi; đăng ký tường minh các render pipe mà game dùng.
import 'pixi.js/graphics';
import 'pixi.js/text';
import 'pixi.js/particle-container';
import { Application, Text } from 'pixi.js';
import { findGame } from '@livearena/shared';
import { AvatarCache } from './avatars';
import { GAME_REGISTRY } from './games/registry';
import { OverlaySocket, type SocketState } from './net';
import { SoundFx } from './sound';
import { HEIGHT, WIDTH, type Game, type GameContext } from './types';

declare global {
  interface Window {
    __LA_DEBUG__?: Record<string, unknown>;
  }
}

const statusEl = document.getElementById('status')!;

function showStatus(text: string | null): void {
  statusEl.textContent = text ?? '';
  statusEl.style.display = text ? 'block' : 'none';
}

/** Canvas logic 1080×1920, co giãn bằng CSS để vừa cửa sổ (giữ tỉ lệ 9:16). */
function fit(canvas: HTMLCanvasElement): void {
  const scale = Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT);
  canvas.style.width = `${Math.floor(WIDTH * scale)}px`;
  canvas.style.height = `${Math.floor(HEIGHT * scale)}px`;
}

async function main(): Promise<void> {
  const gameId = location.pathname.replace(/^\/overlay\/?/, '').split('/')[0] || 'dance-floor';
  const params = new URLSearchParams(location.search);
  const token = params.get('token') ?? '';
  const debug = params.get('debug') === '1';
  const manifest = findGame(gameId);
  const load = GAME_REGISTRY[gameId];
  if (!manifest || !load) {
    showStatus(`Không có game "${gameId}". Kiểm tra lại URL overlay trong Dashboard.`);
    return;
  }
  const transparent = params.has('transparent') ? params.get('transparent') === '1' : manifest.transparentByDefault;

  const app = new Application();
  await app.init({
    width: WIDTH,
    height: HEIGHT,
    background: '#0b0618',
    backgroundAlpha: transparent ? 0 : 1,
    antialias: true,
    preference: 'webgl',
    resolution: 1,
  });
  const stage = document.getElementById('stage')!;
  stage.appendChild(app.canvas);
  fit(app.canvas);
  window.addEventListener('resize', () => fit(app.canvas));

  const ctx: GameContext = {
    width: WIDTH,
    height: HEIGHT,
    params,
    debug,
    config: null,
    avatars: new AvatarCache(),
    sound: params.get('sound') === '1' ? new SoundFx() : null,
  };
  const game: Game = await load();
  await game.init(app, ctx);

  let socketState: SocketState = 'connecting';
  if (debug) setupDebug(app, game, () => socketState);

  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const url = `${proto}://${location.host}/ws?role=overlay&game=${encodeURIComponent(gameId)}&token=${encodeURIComponent(token)}`;
  new OverlaySocket(url, {
    onState(s) {
      socketState = s;
      if (s === 'unauthorized') showStatus('Token overlay không hợp lệ hoặc đã đổi. Hãy copy lại URL từ Dashboard.');
      else if (debug && s === 'closed') showStatus('Mất kết nối server, đang thử lại...');
      else showStatus(null);
    },
    onMessage(msg) {
      switch (msg.kind) {
        case 'snapshot':
          game.applySnapshot(msg.payload);
          break;
        case 'action':
          game.handle(msg.payload);
          break;
        case 'config':
          ctx.config = msg.payload;
          game.onConfig?.(msg.payload);
          break;
        default:
          break;
      }
    },
  }).start();
}

function setupDebug(app: Application, game: Game, state: () => SocketState): void {
  const fps = new Text({
    text: 'FPS',
    style: { fontFamily: 'monospace', fontSize: 28, fill: '#00ff88', stroke: { color: '#000', width: 4 } },
  });
  fps.position.set(12, HEIGHT - 48);
  fps.zIndex = 10_000;
  app.stage.sortableChildren = true;
  app.stage.addChild(fps);
  let acc = 0;
  app.ticker.add((t) => {
    acc += t.deltaMS;
    if (acc < 500) return;
    acc = 0;
    fps.text = `FPS ${app.ticker.FPS.toFixed(0)} · ${state()}`;
  });
  window.__LA_DEBUG__ = {
    game: game.id,
    get fps() {
      return app.ticker.FPS;
    },
    get connection() {
      return state();
    },
    get state() {
      return game.debugState?.() ?? {};
    },
  };
}

main().catch((err: unknown) => {
  console.error(err);
  showStatus('Overlay gặp lỗi khi khởi động (WebGL không khả dụng?). Xem console để biết chi tiết.');
});

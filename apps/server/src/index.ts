import { existsSync } from 'node:fs';
import { buildApp, createLogger } from './app';
import { isLoopbackHost, loadConfig } from './config';
import { DASHBOARD_DIST } from './http/static';

async function main(): Promise<void> {
  const config = loadConfig();
  const log = createLogger(config.LOG_LEVEL);
  // `pnpm dev`: Vite phục vụ dashboard (:5173) và overlay (:5174); server chỉ lo API/WS.
  const dev = process.argv.includes('--dev');
  if (dev) config.DASHBOARD_URL ??= 'http://localhost:5173';
  const { app, store } = await buildApp({ config, log, serveStatic: !dev });

  if (!isLoopbackHost(config.HOST)) {
    log.warn(
      `⚠️  Server đang mở ra mạng LAN (HOST=${config.HOST}). Ai trong mạng biết token đều truy cập được. Chỉ bật khi thật sự cần.`,
    );
  }

  await app.listen({ port: config.PORT, host: config.HOST });

  const adminToken = store.getToken('adminToken');
  const shownHost = isLoopbackHost(config.HOST) ? 'localhost' : config.HOST;
  const base =
    config.DASHBOARD_URL ?? (existsSync(DASHBOARD_DIST) ? `http://${shownHost}:${config.PORT}` : null);
  if (base) {
    const lan = isLoopbackHost(config.HOST) ? '' : `\n  ➜  Máy khác trong LAN: ${base}/?token=${adminToken}`;
    log.info(`\n\n  ➜  Dashboard LiveArena: ${base}/${lan}\n`);
  } else {
    log.info('Chưa có bản build dashboard. Chạy "pnpm dev" (dev) hoặc "pnpm build" rồi "pnpm start".');
  }

  const shutdown = async (signal: string) => {
    log.info(`Nhận ${signal}, đang tắt server...`);
    await app.close();
    process.exit(0);
  };
  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err: unknown) => {
  console.error('Không khởi động được LiveArena:', err);
  process.exit(1);
});

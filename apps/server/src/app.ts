import Fastify, { LogController, type FastifyBaseLogger, type FastifyInstance } from 'fastify';
import websocket from '@fastify/websocket';
import { pino, type Logger } from 'pino';
import type { AppConfig } from './config';
import { openDb, type DB } from './db/db';
import { Store } from './db/store';
import { Hub } from './hub';
import { registerApi } from './http/api';
import { registerImageProxy } from './http/img';
import { registerStatic } from './http/static';
import { registerWs } from './http/ws';
import type { ConnectionFactory } from './providers/tiktok/provider';

export interface BuildOptions {
  config: AppConfig;
  db?: DB;
  log?: Logger;
  tiktokFactory?: ConnectionFactory;
  serveStatic?: boolean;
}

export interface App {
  app: FastifyInstance;
  hub: Hub;
  store: Store;
  db: DB;
}

export function createLogger(level: string): Logger {
  const pretty = process.stdout.isTTY && level !== 'silent';
  return pino({
    level,
    ...(pretty
      ? {
          transport: {
            target: 'pino-pretty',
            options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
          },
        }
      : {}),
  });
}

export async function buildApp(opts: BuildOptions): Promise<App> {
  const log = opts.log ?? createLogger(opts.config.LOG_LEVEL);
  const db = opts.db ?? openDb(opts.config.DB_PATH);
  const store = new Store(db);
  const hub = new Hub({
    store,
    log,
    signApiKey: opts.config.SIGN_API_KEY,
    signApiBaseUrl: opts.config.SIGN_API_BASE_URL,
    ...(opts.tiktokFactory ? { tiktokFactory: opts.tiktokFactory } : {}),
  });

  const app = Fastify({
    loggerInstance: log as FastifyBaseLogger,
    logController: new LogController({ disableRequestLogging: true }),
    bodyLimit: 256 * 1024,
  });
  app.addHook('onSend', async (_req, reply) => {
    void reply.header('X-Content-Type-Options', 'nosniff').header('Referrer-Policy', 'no-referrer');
  });
  await app.register(websocket, { options: { maxPayload: 64 * 1024 } });
  app.get('/healthz', async () => ({ ok: true }));
  registerWs(app, hub, store);
  registerApi(app, hub, store);
  registerImageProxy(app);
  if (opts.serveStatic !== false) await registerStatic(app);

  app.addHook('onClose', async () => {
    await hub.stop();
    db.close();
  });
  hub.start();
  return { app, hub, store, db };
}

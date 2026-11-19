import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  AutoSimRequest,
  ConnectRequest,
  GAMES,
  RuleSet,
  Settings,
  SimulateRequest,
  findGame,
} from '@livearena/shared';
import type { Hub } from '../hub';
import type { Store } from '../db/store';
import { isLocalRequest, tokenEquals } from './auth';

class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) {
    const msg = r.error.issues
      .map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message))
      .join('; ');
    throw new HttpError(400, msg);
  }
  return r.data;
}

const GameParam = z.object({ game: z.string().refine((g) => !!findGame(g), 'Game không tồn tại') });

export function registerApi(app: FastifyInstance, hub: Hub, store: Store): void {
  app.setErrorHandler((err, req, reply) => {
    const status =
      err instanceof HttpError ? err.statusCode : ((err as { statusCode?: number }).statusCode ?? 500);
    if (status >= 500) req.log.error({ err }, 'Lỗi xử lý request');
    void reply.status(status).send({ error: status >= 500 ? 'Lỗi máy chủ' : (err as Error).message });
  });

  /** Dashboard trên chính máy streamer lấy admin token tự động. */
  app.get('/api/bootstrap', async (req) => {
    if (!isLocalRequest(req.socket.remoteAddress, req.headers.host)) {
      throw new HttpError(
        403,
        'Chỉ truy cập được từ máy chạy server. Hãy mở link dashboard có ?token= in trong console.',
      );
    }
    return { adminToken: store.getToken('adminToken') };
  });

  app.register(async (api) => {
    api.addHook('onRequest', async (req) => {
      if (!tokenEquals(req.headers['x-admin-token'], store.getToken('adminToken'))) {
        throw new HttpError(401, 'Sai hoặc thiếu admin token');
      }
    });

    api.get('/api/state', async () => ({
      status: hub.status(),
      overlayToken: store.getToken('overlayToken'),
      settings: hub.getSettings(),
      games: GAMES.map(({ id, name, description, transparentByDefault, supportedActions }) => ({
        id,
        name,
        description,
        transparentByDefault,
        supportedActions,
      })),
    }));

    api.post('/api/connect', async (req) => {
      const { username } = parse(ConnectRequest, req.body);
      await hub.connectTikTok(username);
      return hub.status();
    });

    api.post('/api/disconnect', async () => {
      await hub.tiktok.disconnect();
      return hub.status();
    });

    api.post('/api/simulate', async (req) => {
      hub.simulate(parse(SimulateRequest, req.body));
      return { ok: true };
    });

    api.post('/api/simulate/auto', async (req) => {
      const { enabled, ratePerSec } = parse(AutoSimRequest, req.body);
      hub.setAutoSim(enabled, ratePerSec);
      return hub.status();
    });

    api.get('/api/rules', async () => Object.fromEntries(GAMES.map((g) => [g.id, store.getRules(g.id)])));

    api.put('/api/rules/:game', async (req) => {
      const { game } = parse(GameParam, req.params);
      const rules = parse(RuleSet, req.body);
      store.saveRules(game, rules);
      hub.setRules(game, rules);
      return rules;
    });

    api.post('/api/rules/:game/reset', async (req) => {
      const { game } = parse(GameParam, req.params);
      const rules = store.resetRules(game);
      hub.setRules(game, rules);
      return rules;
    });

    api.get('/api/settings', async () => hub.getSettings());

    api.put('/api/settings', async (req) => {
      const s = parse(Settings, req.body);
      hub.applySettings(s);
      return s;
    });

    api.post('/api/token/rotate', async () => {
      const overlayToken = store.rotateToken('overlayToken');
      hub.closeOverlays(4401, 'token rotated');
      return { overlayToken };
    });

    api.get('/api/leaderboard', async (req) => {
      const { scope } = parse(
        z.object({ scope: z.enum(['session', 'total']).default('session') }),
        req.query,
      );
      return { scope, sessionId: hub.sessionId, rows: store.leaderboard(scope, hub.sessionId, 50) };
    });

    api.post('/api/session/reset', async () => {
      hub.resetSession();
      return { sessionId: hub.sessionId };
    });
  });
}

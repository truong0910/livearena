import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ClientMessage, makeMessage } from '@livearena/shared';
import type { Hub } from '../hub';
import type { Store } from '../db/store';
import { tokenEquals } from './auth';

const WsQuery = z.discriminatedUnion('role', [
  z.object({ role: z.literal('dashboard'), token: z.string() }),
  z.object({ role: z.literal('overlay'), token: z.string(), game: z.string().max(64) }),
]);

const HEARTBEAT_MS = 20_000;

export function registerWs(app: FastifyInstance, hub: Hub, store: Store): void {
  app.get('/ws', { websocket: true }, (socket, req) => {
    const q = WsQuery.safeParse(req.query);
    if (!q.success) {
      socket.close(4400, 'bad request');
      return;
    }
    const admin = store.getToken('adminToken');
    if (q.data.role === 'dashboard') {
      if (!tokenEquals(q.data.token, admin)) {
        socket.close(4401, 'unauthorized');
        return;
      }
      hub.attachDashboard(socket);
    } else {
      const overlay = store.getToken('overlayToken');
      if (!tokenEquals(q.data.token, overlay) && !tokenEquals(q.data.token, admin)) {
        socket.close(4401, 'unauthorized');
        return;
      }
      if (!hub.attachOverlay(q.data.game, socket)) {
        socket.close(4404, 'unknown game');
        return;
      }
    }

    let alive = true;
    socket.on('pong', () => (alive = true));
    const hb = setInterval(() => {
      if (!alive) {
        socket.terminate();
        return;
      }
      alive = false;
      socket.ping();
    }, HEARTBEAT_MS);
    socket.once('close', () => clearInterval(hb));

    socket.on('message', (raw) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(raw));
      } catch {
        return;
      }
      const msg = ClientMessage.safeParse(parsed);
      if (!msg.success) {
        req.log.debug({ issues: msg.error.issues }, 'WS message không hợp lệ');
        return;
      }
      if (msg.data.kind === 'ping')
        socket.send(JSON.stringify(makeMessage('ping', { t: msg.data.payload.t })));
    });
  });
}

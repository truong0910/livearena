import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { pino } from 'pino';
import { ServerMessage, type GameAction } from '@livearena/shared';
import { buildApp, type App } from '../src/app';
import { EnvSchema } from '../src/config';
import { openDb } from '../src/db/db';

let ctx: App;
let base: string;
let admin: string;
let overlay: string;

beforeEach(async () => {
  const config = EnvSchema.parse({ PORT: '0', DB_PATH: ':memory:', LOG_LEVEL: 'silent' });
  ctx = await buildApp({
    config,
    db: openDb(':memory:'),
    log: pino({ level: 'silent' }),
    serveStatic: false,
  });
  await ctx.app.listen({ port: 0, host: '127.0.0.1' });
  const addr = ctx.app.server.address();
  base = `127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
  admin = ctx.store.getToken('adminToken');
  overlay = ctx.store.getToken('overlayToken');
});

afterEach(async () => {
  await ctx.app.close();
});

/** Client WS giả làm overlay, gom message đã validate bằng zod. */
function connect(query: string) {
  const ws = new WebSocket(`ws://${base}/ws?${query}`);
  const messages: ServerMessage[] = [];
  const waiters: (() => void)[] = [];
  ws.on('message', (raw) => {
    messages.push(ServerMessage.parse(JSON.parse(String(raw))));
    waiters.splice(0).forEach((w) => w());
  });
  const closed = new Promise<number>((r) => ws.on('close', (code) => r(code)));
  async function waitFor<T>(pick: (m: ServerMessage[]) => T | undefined, ms = 4000): Promise<T> {
    const deadline = Date.now() + ms;
    for (;;) {
      const v = pick(messages);
      if (v !== undefined) return v;
      if (Date.now() > deadline)
        throw new Error(`timeout; got ${JSON.stringify(messages.map((m) => m.kind))}`);
      await new Promise<void>((r) => {
        waiters.push(r);
        setTimeout(r, 100);
      });
    }
  }
  return { ws, messages, waitFor, closed };
}

const actions = (m: ServerMessage[]): GameAction[] =>
  m.flatMap((x) => (x.kind === 'action' ? [x.payload] : []));

async function api(path: string, body?: unknown, token = admin) {
  const res = await fetch(`http://${base}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', 'x-admin-token': token },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

describe('Server + SimulatorProvider + WS overlay', () => {
  it('overlay nhận config + snapshot, rồi nhận GameAction khi giả lập bình luận và quà', async () => {
    const o = connect(`role=overlay&game=dance-floor&token=${overlay}`);
    await o.waitFor((m) => m.find((x) => x.kind === 'snapshot'));
    expect(o.messages[0]!.kind).toBe('config');

    expect((await api('/api/simulate', { kind: 'chat', text: '!nhay' })).status).toBe(200);
    const dance = await o.waitFor((m) => actions(m).find((a) => a.type === 'dance'));
    expect(actions(o.messages).some((a) => a.type === 'joinFloor')).toBe(true);
    expect(dance).toMatchObject({ type: 'dance', seconds: 3 });

    await api('/api/simulate', { kind: 'bigGift' });
    await o.waitFor((m) => actions(m).find((a) => a.type === 'spotlight'));
    const top = await o.waitFor((m) => actions(m).find((a) => a.type === 'top' && a.entries.length > 0));
    expect(top).toMatchObject({ type: 'top' });
    o.ws.close();
  });

  it('combo 50 Rose → alerts nhận đúng 1 thông báo ×50', async () => {
    const o = connect(`role=overlay&game=alerts&token=${overlay}`);
    await o.waitFor((m) => m.find((x) => x.kind === 'snapshot'));
    await api('/api/simulate', { kind: 'combo', count: 50 });
    const alert = await o.waitFor((m) => actions(m).find((a) => a.type === 'alert'));
    expect(alert).toMatchObject({ kind: 'gift', giftName: 'Rose', count: 50 });
    await new Promise((r) => setTimeout(r, 300));
    expect(actions(o.messages).filter((a) => a.type === 'alert')).toHaveLength(1);
    o.ws.close();
  });

  it('overlay kết nối lại nhận snapshot chứa người đã lên sàn', async () => {
    const o1 = connect(`role=overlay&game=dance-floor&token=${overlay}`);
    await o1.waitFor((m) => m.find((x) => x.kind === 'snapshot'));
    await api('/api/simulate', { kind: 'chat', text: 'xin chào' });
    await o1.waitFor((m) => actions(m).find((a) => a.type === 'joinFloor'));
    o1.ws.close();
    const o2 = connect(`role=overlay&game=dance-floor&token=${overlay}`);
    const snap = await o2.waitFor((m) => m.find((x) => x.kind === 'snapshot'));
    expect(snap.kind === 'snapshot' && snap.payload.players.length).toBe(1);
    o2.ws.close();
  });

  it('từ chối token sai, game lạ; đổi token đóng overlay cũ', async () => {
    expect(await connect('role=overlay&game=dance-floor&token=sai').closed).toBe(4401);
    expect(await connect(`role=overlay&game=khong-co&token=${overlay}`).closed).toBe(4404);
    expect(await connect(`role=dashboard&token=${overlay}`).closed).toBe(4401);
    expect((await api('/api/state', undefined, 'sai')).status).toBe(401);

    const o = connect(`role=overlay&game=alerts&token=${overlay}`);
    await o.waitFor((m) => m.find((x) => x.kind === 'snapshot'));
    const rotated = await api('/api/token/rotate', {});
    expect(rotated.body.overlayToken).not.toBe(overlay);
    expect(await o.closed).toBe(4401);
  });

  it('dashboard nhận status và event; từ cấm bị đánh dấu filtered và không tới overlay', async () => {
    const settings = (await api('/api/state')).body.settings as Record<string, unknown>;
    const res = await fetch(`http://${base}/api/settings`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', 'x-admin-token': admin },
      body: JSON.stringify({ ...settings, bannedWords: ['tucam'] }),
    });
    expect(res.status).toBe(200);
    const d = connect(`role=dashboard&token=${admin}`);
    const o = connect(`role=overlay&game=alerts&token=${overlay}`);
    await d.waitFor((m) => m.find((x) => x.kind === 'status'));
    await o.waitFor((m) => m.find((x) => x.kind === 'snapshot'));
    await api('/api/simulate', { kind: 'chat', text: 'đây là TUCAM nhé' });
    const ev = await d.waitFor((m) => m.find((x) => x.kind === 'event'));
    expect(ev.kind === 'event' && ev.payload.filtered).toBe(true);
    await new Promise((r) => setTimeout(r, 300));
    expect(actions(o.messages).filter((a) => a.type === 'chat')).toHaveLength(0);
    d.ws.close();
    o.ws.close();
  });

  it('validate input API trả lỗi 400 tiếng Việt', async () => {
    const r = await api('/api/connect', { username: '' });
    expect(r.status).toBe(400);
    expect(String(r.body.error)).toContain('username');
    expect((await api('/api/simulate', { kind: 'nope' })).status).toBe(400);
  });
});

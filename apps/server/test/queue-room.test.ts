import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type GameAction } from '@livearena/shared';
import { ActionQueue } from '../src/rules/queue';
import { RoomState } from '../src/rules/room';

const u = (id: string) => ({ id, uniqueId: id, nickname: id });
const join = (id: string): GameAction => ({ type: 'joinFloor', user: u(id) });

describe('ActionQueue', () => {
  it('ưu tiên cao ra trước, cùng ưu tiên giữ thứ tự FIFO', () => {
    const q = new ActionQueue({ maxPerSec: 100 });
    q.push(join('chat1'), 100, 0);
    q.push(join('gift'), 2000, 0);
    q.push(join('chat2'), 100, 0);
    q.push(join('follow'), 500, 0);
    const ids = q.take(0).map((a) => (a.type === 'joinFloor' ? a.user.id : ''));
    expect(ids).toEqual(['gift', 'follow', 'chat1', 'chat2']);
  });

  it('không bao giờ vượt N action trong cửa sổ 1 giây', () => {
    const q = new ActionQueue({ maxPerSec: 5 });
    for (let i = 0; i < 20; i++) q.push(join(`u${i}`), 100, 0);
    expect(q.take(0)).toHaveLength(5);
    expect(q.take(500)).toHaveLength(0);
    expect(q.take(999)).toHaveLength(0);
    expect(q.take(1000)).toHaveLength(5);
    // Mô phỏng gọi mỗi 50ms trong 3 giây: mọi cửa sổ 1s có ≤ 5 action.
    const q2 = new ActionQueue({ maxPerSec: 5, ttlMs: 60_000 });
    for (let i = 0; i < 100; i++) q2.push(join(`u${i}`), 100, 0);
    const sent: number[] = [];
    for (let t = 0; t <= 3000; t += 50) for (const _ of q2.take(t)) sent.push(t);
    for (const t of sent) expect(sent.filter((s) => s > t - 1000 && s <= t).length).toBeLessThanOrEqual(5);
  });

  it('khi đầy thì bỏ phần tử ưu tiên thấp nhất; bỏ action quá TTL', () => {
    const q = new ActionQueue({ maxPerSec: 100, maxSize: 2, ttlMs: 1000 });
    q.push(join('low'), 1, 0);
    q.push(join('high'), 10, 0);
    q.push(join('mid'), 5, 0);
    expect(q.size).toBe(2);
    expect(q.take(0).map((a) => (a.type === 'joinFloor' ? a.user.id : ''))).toEqual(['high', 'mid']);
    q.push(join('old'), 1, 0);
    expect(q.take(2000)).toHaveLength(0);
  });
});

describe('RoomState', () => {
  const cfg = { ...DEFAULT_SETTINGS, maxPlayers: 2, idleTimeoutSec: 60, energyMax: 10, boomSeconds: 10 };

  it('joinFloor thêm người; đầy thì người ít hoạt động nhất rời sàn', () => {
    const r = new RoomState('dance-floor', cfg);
    expect(r.apply(join('a'), 0)).toEqual([join('a')]);
    r.apply(join('b'), 1);
    r.apply({ type: 'dance', user: u('a'), style: 'spin', seconds: 3 }, 2); // a hoạt động lại
    const out = r.apply(join('c'), 3);
    expect(out).toEqual([{ type: 'leaveFloor', userId: 'b' }, join('c')]);
    expect(r.snapshot().players.map((p) => p.user.id)).toEqual(['a', 'c']);
  });

  it('người không tương tác quá idleTimeout bị cho rời sàn', () => {
    const r = new RoomState('dance-floor', cfg);
    r.apply(join('a'), 0);
    r.apply(join('b'), 30_000);
    expect(r.tick(60_001)).toEqual([{ type: 'leaveFloor', userId: 'a' }]);
    expect(r.playerCount).toBe(1);
  });

  it('năng lượng đầy → BÙNG NỔ, bỏ qua like trong lúc nổ, hết giờ thì reset', () => {
    const r = new RoomState('dance-floor', cfg);
    expect(r.apply({ type: 'addEnergy', amount: 4 }, 0)).toEqual([{ type: 'energy', value: 4, max: 10 }]);
    expect(r.apply({ type: 'addEnergy', amount: 100 }, 1)).toEqual([
      { type: 'energy', value: 10, max: 10 },
      { type: 'boom', seconds: 10 },
    ]);
    expect(r.apply({ type: 'addEnergy', amount: 1 }, 2)).toEqual([]);
    expect(r.snapshot().boomUntil).toBe(10_001);
    expect(r.tick(10_001)).toEqual([{ type: 'energy', value: 0, max: 10 }]);
  });

  it('badge chỉ gửi một lần; firework cho người chưa lên sàn sẽ đưa họ lên sàn', () => {
    const r = new RoomState('dance-floor', cfg);
    const badge: GameAction = { type: 'badge', user: u('a'), badge: 'fan' };
    expect(r.apply(badge, 0)).toEqual([join('a'), badge]);
    expect(r.apply(badge, 1)).toEqual([]);
    expect(r.snapshot().players[0]!.badges).toEqual(['fan']);
  });

  it('snapshot chứa top và energy', () => {
    const r = new RoomState('dance-floor', cfg);
    r.apply({ type: 'top', entries: [{ user: u('a'), diamonds: 5 }] }, 0);
    expect(r.snapshot()).toMatchObject({
      game: 'dance-floor',
      top: [{ diamonds: 5 }],
      energy: { value: 0, max: 10 },
    });
  });
});

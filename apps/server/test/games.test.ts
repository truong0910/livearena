import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, GAMES, RuleSet, type GameAction, type LiveEvent } from '@livearena/shared';
import { evaluate } from '../src/rules/engine';
import { RoomState } from '../src/rules/room';

const u = (id: string) => ({ id, uniqueId: id, nickname: id });
const base = { id: 'e', ts: 0, source: 'simulator' as const };
const ctx = (random = () => 0) => ({ now: 0, random, lastFired: () => undefined });
const game = (id: string) => GAMES.find((g) => g.id === id)!;
const run = (gameId: string, e: LiveEvent, random?: () => number) =>
  evaluate(game(gameId).defaultRules, e, ctx(random)).actions.map((a) => a.action);

describe('Kéo Co – luật mặc định', () => {
  it('bình luận 1 / đỏ vào đội Đỏ, 2 / xanh vào đội Xanh (kể cả chữ có dấu)', () => {
    const team = (text: string) => run('tug-of-war', { type: 'chat', ...base, user: u('a'), text });
    expect(team('1')).toEqual([{ type: 'joinTeam', user: u('a'), team: 'red' }]);
    expect(team('Đỏ nha')).toEqual([{ type: 'joinTeam', user: u('a'), team: 'red' }]);
    expect(team('2')).toEqual([{ type: 'joinTeam', user: u('a'), team: 'blue' }]);
    expect(team('xanh')).toEqual([{ type: 'joinTeam', user: u('a'), team: 'blue' }]);
    expect(team('12 người')).toEqual([]);
  });

  it('like cộng điểm theo số like, quà theo kim cương', () => {
    expect(run('tug-of-war', { type: 'like', ...base, user: u('a'), count: 7 })).toEqual([
      { type: 'addScore', user: u('a'), points: 7 },
    ]);
    const gift: LiveEvent = {
      type: 'gift',
      ...base,
      user: u('a'),
      giftId: 1,
      giftName: 'Rose',
      diamonds: 3,
      count: 3,
    };
    expect(run('tug-of-war', gift)).toEqual([{ type: 'addScore', user: u('a'), points: 15 }]);
  });
});

describe('Vòng quay', () => {
  it('quà → spin với ô do server chọn từ random', () => {
    const gift: LiveEvent = {
      type: 'gift',
      ...base,
      user: u('a'),
      giftId: 1,
      giftName: 'Rose',
      diamonds: 1,
      count: 1,
    };
    const [a] = run('lucky-wheel', gift, () => 0.99) as Extract<GameAction, { type: 'spin' }>[];
    expect(a!.prizes.length).toBe(8);
    expect(a!.index).toBe(7);
  });

  it('schema từ chối vòng quay ít hơn 2 ô', () => {
    expect(
      RuleSet.safeParse([{ when: { type: 'gift' }, do: { action: 'spin', prizes: ['A'] } }]).success,
    ).toBe(false);
  });
});

describe('RoomState – điểm, đội, vòng chơi', () => {
  it('game đội: người chưa chọn đội được xếp vào đội ít người hơn', () => {
    const r = new RoomState('tug-of-war', DEFAULT_SETTINGS, { mode: 'team', target: 100 });
    r.apply({ type: 'joinTeam', user: u('a'), team: 'red' }, 0);
    const out = r.apply({ type: 'addScore', user: u('b'), points: 5 }, 1);
    expect(out).toContainEqual({ type: 'joinTeam', user: u('b'), team: 'blue' });
    expect(out.at(-1)).toMatchObject({
      type: 'score',
      total: 5,
      team: 'blue',
      teamScores: { red: 0, blue: 5 },
    });
  });

  it('game đội: chênh lệch đạt target → đội dẫn thắng, điểm về 0, đội được giữ', () => {
    const r = new RoomState('tug-of-war', DEFAULT_SETTINGS, { mode: 'team', target: 10 });
    r.apply({ type: 'joinTeam', user: u('a'), team: 'red' }, 0);
    r.apply({ type: 'joinTeam', user: u('b'), team: 'blue' }, 0);
    r.apply({ type: 'addScore', user: u('b'), points: 4 }, 1);
    // 9 điểm chênh: chưa thắng; thêm 1 → chênh 10 = target → Đỏ thắng.
    expect(r.apply({ type: 'addScore', user: u('a'), points: 13 }, 2).at(-1)).toMatchObject({
      type: 'score',
    });
    expect(r.apply({ type: 'addScore', user: u('a'), points: 1 }, 3).at(-1)).toEqual({
      type: 'roundWin',
      team: 'red',
    });
    const snap = r.snapshot();
    expect(snap.teamScores).toEqual({ red: 0, blue: 0 });
    expect(snap.players.map((p) => [p.user.id, p.team, p.score])).toEqual([
      ['b', 'blue', 0],
      ['a', 'red', 0],
    ]);
  });

  it('game cá nhân: người đạt target thắng, mọi người về 0', () => {
    const r = new RoomState('heart-race', DEFAULT_SETTINGS, { mode: 'solo', target: 10 });
    r.apply({ type: 'addScore', user: u('a'), points: 6 }, 0);
    r.apply({ type: 'addScore', user: u('b'), points: 3 }, 1);
    const out = r.apply({ type: 'addScore', user: u('a'), points: 4 }, 2);
    expect(out.at(-1)).toEqual({ type: 'roundWin', user: u('a') });
    expect(r.snapshot().players.every((p) => p.score === 0)).toBe(true);
  });

  it('game không có vòng chơi: chỉ cộng điểm, không có roundWin', () => {
    const r = new RoomState('x', DEFAULT_SETTINGS);
    const out = r.apply({ type: 'addScore', user: u('a'), points: 1e6 }, 0);
    expect(out.map((a) => a.type)).toEqual(['joinFloor', 'score']);
  });
});

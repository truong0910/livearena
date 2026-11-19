import { describe, expect, it } from 'vitest';
import { GAMES, RuleSet, type LiveEvent, type RuleInput } from '@livearena/shared';
import { evaluate, fireworkScale, priorityOf, type EvalContext } from '../src/rules/engine';

const user = { id: 'u1', uniqueId: 'u1', nickname: 'U1' };
const base = { id: 'e', ts: 0, source: 'simulator' as const };
const chat = (text: string, u = user): LiveEvent => ({ type: 'chat', ...base, user: u, text });
const gift = (giftName: string, diamonds: number, count = 1): LiveEvent => ({
  type: 'gift',
  ...base,
  user,
  giftId: 1,
  giftName,
  diamonds,
  count,
});
const rules = (r: RuleInput[]) => RuleSet.parse(r);

function ctx(now = 0, fired = new Map<string, number>()): EvalContext {
  return { now, random: () => 0, lastFired: (k) => fired.get(k) };
}

const DANCE_FLOOR = GAMES.find((g) => g.id === 'dance-floor')!.defaultRules;

describe('Rules Engine – từng loại luật', () => {
  it('chat → joinFloor', () => {
    const r = evaluate(rules([{ when: { type: 'chat' }, do: { action: 'joinFloor' } }]), chat('hi'), ctx());
    expect(r.actions.map((a) => a.action)).toEqual([{ type: 'joinFloor', user }]);
  });

  it('textMatches là regex không phân biệt hoa thường', () => {
    const rs = rules([
      { when: { type: 'chat', textMatches: '^!nhay' }, do: { action: 'dance', style: 'random' } },
    ]);
    expect(evaluate(rs, chat('!NHAY nào'), ctx()).actions).toHaveLength(1);
    expect(evaluate(rs, chat('mình !nhay'), ctx()).actions).toHaveLength(0);
    expect(evaluate(rs, chat('!nhay'), ctx()).actions[0]!.action).toMatchObject({
      type: 'dance',
      style: 'spin',
      seconds: 3,
    });
  });

  it('like → addEnergy = count × amountPerLike', () => {
    const rs = rules([{ when: { type: 'like' }, do: { action: 'addEnergy', amountPerLike: 2 } }]);
    const e: LiveEvent = { type: 'like', ...base, user, count: 7 };
    expect(evaluate(rs, e, ctx()).actions[0]!.action).toEqual({ type: 'addEnergy', amount: 14 });
  });

  it('gift: minDiamonds, giftName, firework scale theo kim cương', () => {
    const rs = rules([
      { when: { type: 'gift', minDiamonds: 1 }, do: { action: 'firework', scaleByDiamonds: true } },
      { when: { type: 'gift', giftName: 'rose' }, do: { action: 'spotlight', seconds: 5 } },
      { when: { type: 'gift', minDiamonds: 100 }, do: { action: 'badge', badge: 'fan' } },
    ]);
    const small = evaluate(rs, gift('Rose', 1), ctx()).actions.map((a) => a.action.type);
    expect(small).toEqual(['firework', 'spotlight']);
    const big = evaluate(rs, gift('Galaxy', 1000), ctx()).actions;
    expect(big.map((a) => a.action.type)).toEqual(['firework', 'badge']);
    expect(big[0]!.action).toMatchObject({ diamonds: 1000, scale: 4 });
    expect(fireworkScale(0)).toBe(1);
    expect(fireworkScale(1e9)).toBe(5);
  });

  it('follow → badge; alert cho gift/follow/share; chat action', () => {
    const rs = rules([
      { when: { type: 'follow' }, do: { action: 'badge', badge: 'fan' } },
      { when: { type: 'follow' }, do: { action: 'alert' } },
      { when: { type: 'gift' }, do: { action: 'alert' } },
      { when: { type: 'chat' }, do: { action: 'chat' } },
    ]);
    expect(evaluate(rs, { type: 'follow', ...base, user }, ctx()).actions.map((a) => a.action)).toEqual([
      { type: 'badge', user, badge: 'fan' },
      { type: 'alert', kind: 'follow', user },
    ]);
    expect(evaluate(rs, gift('Rose', 50, 50), ctx()).actions[0]!.action).toMatchObject({
      type: 'alert',
      kind: 'gift',
      count: 50,
    });
    expect(evaluate(rs, chat('xin chào'), ctx()).actions[0]!.action).toEqual({
      type: 'chat',
      user,
      text: 'xin chào',
    });
  });

  it('bỏ qua luật bị tắt và sự kiện không khớp loại', () => {
    const rs = rules([{ enabled: false, when: { type: 'chat' }, do: { action: 'joinFloor' } }]);
    expect(evaluate(rs, chat('hi'), ctx()).actions).toHaveLength(0);
    expect(evaluate(DANCE_FLOOR, { type: 'roomStats', ...base, viewerCount: 1 }, ctx()).actions).toHaveLength(
      0,
    );
  });

  it('luật mặc định dance-floor: chat "!nhay" → joinFloor + dance', () => {
    const types = evaluate(DANCE_FLOOR, chat('!nhay'), ctx()).actions.map((a) => a.action.type);
    expect(types).toEqual(['joinFloor', 'dance']);
  });
});

describe('Rules Engine – cooldown', () => {
  const rs = rules([{ when: { type: 'chat' }, do: { action: 'joinFloor' }, cooldownSec: 5 }]);

  it('chặn kích hoạt lại trong cooldown theo từng user', () => {
    const fired = new Map<string, number>();
    const first = evaluate(rs, chat('a'), ctx(0, fired));
    expect(first.actions).toHaveLength(1);
    for (const k of first.fired) fired.set(k, 0);
    expect(evaluate(rs, chat('b'), ctx(4_999, fired)).actions).toHaveLength(0);
    const other = { id: 'u2', uniqueId: 'u2', nickname: 'U2' };
    expect(evaluate(rs, chat('c', other), ctx(4_999, fired)).actions).toHaveLength(1);
    expect(evaluate(rs, chat('d'), ctx(5_000, fired)).actions).toHaveLength(1);
  });

  it('không ghi khóa cooldown cho luật cooldown = 0', () => {
    const r = evaluate(rules([{ when: { type: 'chat' }, do: { action: 'joinFloor' } }]), chat('a'), ctx());
    expect(r.fired).toEqual([]);
  });
});

describe('priorityOf', () => {
  it('quà lớn > quà nhỏ > follow > like > chat > member', () => {
    const p = [
      priorityOf(gift('Lion', 29999)),
      priorityOf(gift('Rose', 1)),
      priorityOf({ type: 'follow', ...base, user }),
      priorityOf({ type: 'like', ...base, user, count: 1 }),
      priorityOf(chat('x')),
      priorityOf({ type: 'member', ...base, user }),
    ];
    expect([...p].sort((a, b) => b - a)).toEqual(p);
  });
});

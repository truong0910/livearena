import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, GAMES, RuleSet, type LiveEvent } from '@livearena/shared';
import { migrate, openDb } from '../src/db/db';
import { Store } from '../src/db/store';
import { isAllowedImageUrl } from '../src/http/img';
import { isLocalRequest, tokenEquals } from '../src/http/auth';

const user = (id: string) => ({ id, uniqueId: id, nickname: id.toUpperCase() });
const base = { ts: Date.now(), source: 'simulator' as const };

function store() {
  return new Store(openDb(':memory:'));
}

describe('SQLite Store', () => {
  it('migration idempotent', () => {
    const db = openDb(':memory:');
    expect(migrate(db)).toBe(1);
    expect(db.pragma('user_version', { simple: true })).toBe(1);
  });

  it('token sinh một lần, đổi được', () => {
    const s = store();
    const t = s.getToken('overlayToken');
    expect(t).toMatch(/^[\w-]{20,}$/);
    expect(s.getToken('overlayToken')).toBe(t);
    expect(s.rotateToken('overlayToken')).not.toBe(t);
    expect(s.getToken('adminToken')).not.toBe(s.getToken('overlayToken'));
  });

  it('settings & rules: lưu, đọc, khôi phục mặc định', () => {
    const s = store();
    expect(s.getSettings()).toEqual(DEFAULT_SETTINGS);
    s.saveSettings({ ...DEFAULT_SETTINGS, bannedWords: ['xấu'] });
    expect(s.getSettings().bannedWords).toEqual(['xấu']);
    const custom = RuleSet.parse([{ when: { type: 'share' }, do: { action: 'joinFloor' } }]);
    s.saveRules('dance-floor', custom);
    expect(s.getRules('dance-floor')).toEqual(custom);
    expect(s.resetRules('dance-floor')).toEqual(GAMES[0]!.defaultRules);
  });

  it('thống kê theo phiên và tổng, top người tặng', () => {
    const s = store();
    const s1 = s.currentSession();
    const ev = (e: Record<string, unknown>, i: number) => ({ ...e, ...base, id: `e${i}` }) as LiveEvent;
    s.recordStats(s1, ev({ type: 'chat', user: user('a'), text: 'x' }, 1));
    s.recordStats(s1, ev({ type: 'like', user: user('a'), count: 7 }, 2));
    s.recordStats(
      s1,
      ev({ type: 'gift', user: user('b'), giftId: 1, giftName: 'Rose', diamonds: 50, count: 50 }, 3),
    );
    const s2 = s.startSession('streamer');
    expect(s2).toBeGreaterThan(s1);
    expect(s.currentSession()).toBe(s2);
    s.recordStats(
      s2,
      ev({ type: 'gift', user: user('a'), giftId: 2, giftName: 'Galaxy', diamonds: 1000, count: 1 }, 4),
    );
    expect(s.leaderboard('session', s2).map((r) => [r.userId, r.diamonds])).toEqual([['a', 1000]]);
    const total = s.leaderboard('total', s2);
    expect(total.map((r) => [r.userId, r.diamonds, r.comments, r.likes])).toEqual([
      ['a', 1000, 1, 7],
      ['b', 50, 0, 0],
    ]);
    expect(s.topGifters(s1, 3)).toEqual([{ user: { id: 'b', uniqueId: 'b', nickname: 'B' }, diamonds: 50 }]);
  });

  it('event log tự dọn bản ghi cũ hơn 7 ngày', () => {
    const db = openDb(':memory:');
    const s = new Store(db);
    const id = s.currentSession();
    const old = Date.now() - 8 * 24 * 3600 * 1000;
    s.logEvent(id, { type: 'chat', id: 'old', ts: old, source: 'tiktok', user: user('a'), text: 'cũ' });
    s.logEvent(id, {
      type: 'chat',
      id: 'new',
      ts: Date.now(),
      source: 'tiktok',
      user: user('a'),
      text: 'mới',
    });
    s.pruneEventLog();
    expect((db.prepare('SELECT COUNT(*) AS n FROM event_log').get() as { n: number }).n).toBe(1);
  });
});

describe('Bảo mật HTTP', () => {
  it('proxy ảnh chỉ cho phép https từ CDN TikTok', () => {
    expect(isAllowedImageUrl('https://p16-sign-va.tiktokcdn.com/a.webp')).not.toBeNull();
    expect(isAllowedImageUrl('https://p19.tiktokcdn-us.com/a.jpeg')).not.toBeNull();
    expect(isAllowedImageUrl('http://p16.tiktokcdn.com/a.webp')).toBeNull();
    expect(isAllowedImageUrl('https://evil.com/?x=.tiktokcdn.com')).toBeNull();
    expect(isAllowedImageUrl('https://tiktokcdn.com.evil.com/a.png')).toBeNull();
    expect(isAllowedImageUrl('https://user:pw@p16.tiktokcdn.com/a.png')).toBeNull();
    expect(isAllowedImageUrl('https://127.0.0.1/a.png')).toBeNull();
    expect(isAllowedImageUrl('not a url')).toBeNull();
  });

  it('so sánh token và nhận diện request local (chặn DNS rebinding)', () => {
    expect(tokenEquals('abc', 'abc')).toBe(true);
    expect(tokenEquals('abd', 'abc')).toBe(false);
    expect(tokenEquals(undefined, 'abc')).toBe(false);
    expect(isLocalRequest('127.0.0.1', 'localhost:5173')).toBe(true);
    expect(isLocalRequest('::1', '127.0.0.1:4173')).toBe(true);
    expect(isLocalRequest('127.0.0.1', 'attacker.example:4173')).toBe(false);
    expect(isLocalRequest('192.168.1.5', 'localhost')).toBe(false);
  });
});

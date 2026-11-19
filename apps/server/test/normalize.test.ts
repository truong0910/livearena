import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { LiveEvent, type LiveEventOf } from '@livearena/shared';
import { normalize } from '../src/providers/tiktok/normalize';
import { GiftStreakTracker } from '../src/providers/tiktok/giftStreak';

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const NOW = 1_800_000_000_000;

function event(name: Parameters<typeof normalize>[0], file: string) {
  const n = normalize(name, fixture(file), NOW);
  if (!n || n.kind !== 'event') throw new Error('expected event');
  expect(LiveEvent.safeParse(n.event).success).toBe(true);
  return n.event;
}

describe('normalize (payload tiktok-live-connector 2.5.0)', () => {
  it('chat: lấy content, uniqueId = displayId, avatar https, cờ follower', () => {
    const e = event('chat', 'chat');
    expect(e).toMatchObject({
      type: 'chat',
      id: 'tt:7400000000000000001',
      ts: 1731990000123,
      source: 'tiktok',
      text: '!nhay đi mọi người',
      user: {
        id: '6800000000000000001',
        uniqueId: 'meo.map',
        avatarUrl: 'https://p16-sign-va.tiktokcdn.com/avatar/abc~100x100.webp',
        isFollower: true,
        isModerator: false,
      },
    });
    // Nickname giữ nguyên dạng text, việc escape do tầng hiển thị (không dùng innerHTML).
    expect((e as LiveEventOf<'chat'>).user.nickname).toContain('<script>');
  });

  it('like: count + totalLikes', () => {
    expect(event('like', 'like')).toMatchObject({ type: 'like', count: 15, totalLikes: 12345 });
  });

  it('follow / share / member', () => {
    expect(event('follow', 'social-follow')).toMatchObject({
      type: 'follow',
      user: { uniqueId: 'gau.truc' },
    });
    expect(event('share', 'social-follow').type).toBe('share');
    const m = event('member', 'member');
    // createTime tính bằng giây → đổi sang ms; nickname rỗng → dùng uniqueId
    expect(m).toMatchObject({ type: 'member', ts: 1731990006000, user: { nickname: 'hat.tieu' } });
  });

  it('roomUser → roomStats với viewerCount = total', () => {
    expect(event('roomUser', 'room-user')).toMatchObject({ type: 'roomStats', viewerCount: 1532 });
  });

  it('streamEnd', () => {
    expect(event('streamEnd', 'room-user')).toMatchObject({ type: 'streamEnd' });
  });

  it('bỏ qua payload thiếu user', () => {
    expect(normalize('chat', { content: 'x' }, NOW)).toBeNull();
    expect(normalize('gift', { user: { id: '1' } }, NOW)).toBeNull();
  });

  it('gift không combo: phát ngay, diamonds = giá × count', () => {
    const n = normalize('gift', fixture('gift-single'), NOW);
    expect(n?.kind).toBe('gift');
    if (n?.kind !== 'gift') return;
    expect(n.update.streakable).toBe(false);
    expect(n.update.event).toMatchObject({ giftName: 'Galaxy', count: 1, diamonds: 1000 });
  });
});

describe('GiftStreakTracker', () => {
  const updates = () =>
    (fixture('gift-streak') as unknown[]).map((raw) => {
      const n = normalize('gift', raw, NOW);
      if (n?.kind !== 'gift') throw new Error('expected gift');
      return n.update;
    });

  it('nhiều cập nhật combo → đúng 1 event khi kết thúc, count = tổng', () => {
    const emit = vi.fn();
    const t = new GiftStreakTracker(emit);
    for (const u of updates()) t.push(u);
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit.mock.calls[0]![0]).toMatchObject({ giftName: 'Rose', count: 5, diamonds: 5 });
  });

  it('combo 50 Rose → 1 event ×50', () => {
    const emit = vi.fn();
    const t = new GiftStreakTracker(emit);
    const [first] = updates();
    for (let n = 1; n <= 50; n++) {
      t.push({ ...first!, ended: false, event: { ...first!.event, count: n, diamonds: n } });
    }
    t.push({ ...first!, ended: true, event: { ...first!.event, count: 50, diamonds: 50 } });
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit.mock.calls[0]![0]).toMatchObject({ count: 50, diamonds: 50 });
  });

  it('thiếu tin kết thúc → tự phát sau timeout, bỏ qua tin kết thúc đến muộn', () => {
    vi.useFakeTimers();
    try {
      const emit = vi.fn();
      const t = new GiftStreakTracker(emit, 10_000);
      const all = updates();
      for (const u of all.slice(0, 3)) t.push(u);
      expect(emit).not.toHaveBeenCalled();
      vi.advanceTimersByTime(10_001);
      expect(emit).toHaveBeenCalledTimes(1);
      expect(emit.mock.calls[0]![0].count).toBe(5);
      t.push(all[3]!);
      expect(emit).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('quà không combo phát ngay', () => {
    const emit = vi.fn();
    const n = normalize('gift', fixture('gift-single'), NOW);
    if (n?.kind !== 'gift') throw new Error();
    new GiftStreakTracker(emit).push(n.update);
    expect(emit).toHaveBeenCalledTimes(1);
  });
});

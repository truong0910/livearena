import { describe, expect, it } from 'vitest';
import {
  ConnectRequest,
  GAMES,
  GameAction,
  LiveEvent,
  RuleSet,
  ServerMessage,
  Settings,
  DEFAULT_SETTINGS,
  makeMessage,
} from '../src';

const user = { id: 'u1', uniqueId: 'meo', nickname: 'Mèo' };

describe('LiveEvent schema', () => {
  it('chấp nhận mọi loại sự kiện hợp lệ', () => {
    const base = { id: 'e', ts: 1, source: 'simulator' as const };
    const events = [
      { type: 'chat', ...base, user, text: 'hi' },
      { type: 'gift', ...base, user, giftId: 1, giftName: 'Rose', diamonds: 5, count: 5 },
      { type: 'like', ...base, user, count: 3, totalLikes: 10 },
      { type: 'follow', ...base, user },
      { type: 'share', ...base, user },
      { type: 'member', ...base, user },
      { type: 'roomStats', ...base, viewerCount: 9 },
      { type: 'streamEnd', ...base },
    ];
    for (const e of events) expect(LiveEvent.safeParse(e).success).toBe(true);
  });

  it('từ chối source lạ, count âm và loại không tồn tại', () => {
    const base = { id: 'e', ts: 1 };
    expect(LiveEvent.safeParse({ type: 'chat', ...base, source: 'youtube', user, text: '' }).success).toBe(
      false,
    );
    expect(LiveEvent.safeParse({ type: 'like', ...base, source: 'tiktok', user, count: -1 }).success).toBe(
      false,
    );
    expect(LiveEvent.safeParse({ type: 'poke', ...base, source: 'tiktok' }).success).toBe(false);
  });
});

describe('Rules schema', () => {
  it('mọi luật mặc định của các game đều hợp lệ', () => {
    for (const g of GAMES) expect(RuleSet.safeParse(g.defaultRules).success).toBe(true);
  });

  it('điền giá trị mặc định enabled/cooldownSec', () => {
    const [r] = RuleSet.parse([{ when: { type: 'chat' }, do: { action: 'joinFloor' } }]);
    expect(r).toMatchObject({ enabled: true, cooldownSec: 0 });
  });

  it('từ chối regex sai và action lạ', () => {
    expect(
      RuleSet.safeParse([{ when: { type: 'chat', textMatches: '([' }, do: { action: 'joinFloor' } }]).success,
    ).toBe(false);
    expect(RuleSet.safeParse([{ when: { type: 'chat' }, do: { action: 'explode' } }]).success).toBe(false);
  });
});

describe('Protocol', () => {
  it('makeMessage tạo message có version, validate được', () => {
    const msg = makeMessage('action', { type: 'joinFloor', user });
    expect(msg.v).toBe(1);
    expect(ServerMessage.safeParse(msg).success).toBe(true);
  });

  it('từ chối message sai version', () => {
    expect(ServerMessage.safeParse({ v: 2, kind: 'ping', payload: { t: 1 } }).success).toBe(false);
  });

  it('GameAction firework giới hạn scale', () => {
    expect(GameAction.safeParse({ type: 'firework', user, diamonds: 1, scale: 99 }).success).toBe(false);
  });

  it('ConnectRequest chuẩn hóa username từ @ hoặc URL', () => {
    expect(ConnectRequest.parse({ username: '@abc' }).username).toBe('abc');
    expect(ConnectRequest.parse({ username: 'https://www.tiktok.com/@abc/live' }).username).toBe('abc');
    expect(ConnectRequest.safeParse({ username: '  ' }).success).toBe(false);
  });

  it('DEFAULT_SETTINGS hợp lệ', () => {
    expect(Settings.parse(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
  });
});

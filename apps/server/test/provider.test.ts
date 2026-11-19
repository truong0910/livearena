import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pino } from 'pino';
import {
  ConnectTimeoutError,
  InvalidResponseCompositeError,
  SchemaDecodeError,
  SignAPIError,
  SignatureRateLimitError,
  UserOfflineError,
} from 'tiktok-live-connector';
import type { LiveEvent } from '@livearena/shared';
import { classifyError } from '../src/providers/tiktok/errors';
import { TikTokProvider, type ConnectionLike } from '../src/providers/tiktok/provider';

class FakeConn extends EventEmitter implements ConnectionLike {
  constructor(private readonly result: () => Promise<unknown>) {
    super();
  }
  connect() {
    return this.result();
  }
  async disconnect() {}
}

const log = pino({ level: 'silent' });

function provider(results: (() => Promise<unknown>)[], maxRetries = 3) {
  const conns: FakeConn[] = [];
  let i = 0;
  const p = new TikTokProvider({
    log,
    maxRetries: () => maxRetries,
    onStatus: () => {},
    factory: () => {
      const c = new FakeConn(results[Math.min(i++, results.length - 1)]!);
      conns.push(c);
      return c;
    },
  });
  const events: LiveEvent[] = [];
  p.on((e) => events.push(e));
  return { p, conns, events };
}

afterEach(() => vi.useRealTimers());

describe('classifyError', () => {
  it('phân loại đúng các lỗi của thư viện', () => {
    expect(classifyError(new UserOfflineError('offline'))).toMatchObject({
      code: 'not_live',
      retryable: false,
    });
    expect(
      classifyError(new SignatureRateLimitError(undefined, 'too many', { headers: {} } as never)),
    ).toMatchObject({ code: 'rate_limited', retryable: true });
    expect(classifyError(new SignAPIError('Sign Error' as never, undefined, undefined, 'x'))).toMatchObject({
      code: 'sign_error',
    });
    expect(
      classifyError(new InvalidResponseCompositeError({} as never, 'Failed to retrieve Room ID')),
    ).toMatchObject({
      code: 'user_not_found',
      retryable: false,
    });
    expect(classifyError(new ConnectTimeoutError('timeout'))).toMatchObject({
      code: 'network',
      retryable: true,
    });
    expect(classifyError(Object.assign(new Error('x'), { code: 'ENOTFOUND' }))).toMatchObject({
      code: 'network',
    });
    expect(classifyError(new SchemaDecodeError('bad proto'))).toMatchObject({
      code: 'protocol',
      retryable: true,
    });
    expect(classifyError(new Error('Unexpected server response: 403'))).toMatchObject({ code: 'protocol' });
    expect(classifyError('weird')).toMatchObject({ code: 'unknown' });
  });

  it('mọi thông điệp đều là tiếng Việt, không rỗng', () => {
    const msg = classifyError(new UserOfflineError('x')).message;
    expect(msg.length).toBeGreaterThan(10);
    expect(msg).toMatch(/LIVE/);
  });
});

describe('TikTokProvider', () => {
  it('kết nối thành công → live, chuẩn hóa và phát sự kiện', async () => {
    const { p, conns, events } = provider([async () => ({ roomId: '1' })]);
    await p.connect({ username: 'abc' });
    expect(p.status()).toBe('live');
    conns[0]!.emit('chat', {
      common: { msgId: '1' },
      user: { id: '9', displayId: 'x', nickname: 'X' },
      content: 'hi',
    });
    expect(events).toMatchObject([{ type: 'chat', text: 'hi', source: 'tiktok' }]);
  });

  it('người dùng không live → offline, không thử lại', async () => {
    const { p, conns } = provider([() => Promise.reject(new UserOfflineError('off'))]);
    await p.connect({ username: 'abc' });
    expect(p.info()).toMatchObject({ status: 'offline', error: { code: 'not_live' } });
    expect(p.info().retry).toBeUndefined();
    expect(conns).toHaveLength(1);
  });

  it('lỗi mạng → thử lại theo backoff rồi thành công', async () => {
    vi.useFakeTimers();
    const fail = () => Promise.reject(Object.assign(new Error('down'), { code: 'ECONNRESET' }));
    const { p, conns } = provider([fail, fail, async () => ({})]);
    await p.connect({ username: 'abc' });
    expect(p.info()).toMatchObject({ status: 'error', error: { code: 'network' }, retry: { attempt: 1 } });
    await vi.advanceTimersByTimeAsync(1_300);
    expect(p.info().retry?.attempt).toBe(2);
    await vi.advanceTimersByTimeAsync(2_500);
    expect(p.status()).toBe('live');
    expect(conns).toHaveLength(3);
  });

  it('dừng thử lại sau maxRetries', async () => {
    vi.useFakeTimers();
    const fail = () => Promise.reject(new ConnectTimeoutError('t'));
    const { p, conns } = provider([fail], 2);
    await p.connect({ username: 'abc' });
    await vi.advanceTimersByTimeAsync(120_000);
    expect(conns).toHaveLength(3);
    expect(p.info()).toMatchObject({ status: 'error' });
    expect(p.info().retry).toBeUndefined();
  });

  it('mất kết nối giữa chừng → tự kết nối lại', async () => {
    vi.useFakeTimers();
    const { p, conns } = provider([async () => ({})]);
    await p.connect({ username: 'abc' });
    conns[0]!.emit('disconnected', { code: 1006 });
    expect(p.status()).toBe('error');
    await vi.advanceTimersByTimeAsync(1_300);
    expect(p.status()).toBe('live');
    expect(conns).toHaveLength(2);
  });

  it('streamEnd → offline, không thử lại, phát event streamEnd', async () => {
    vi.useFakeTimers();
    const { p, conns, events } = provider([async () => ({})]);
    await p.connect({ username: 'abc' });
    conns[0]!.emit('streamEnd', { action: 3 });
    conns[0]!.emit('disconnected', {});
    await vi.advanceTimersByTimeAsync(120_000);
    expect(p.status()).toBe('offline');
    expect(conns).toHaveLength(1);
    expect(events.map((e) => e.type)).toEqual(['streamEnd']);
  });

  it('disconnect thủ công → idle và bỏ qua sự kiện từ kết nối cũ', async () => {
    const { p, conns, events } = provider([async () => ({})]);
    await p.connect({ username: 'abc' });
    await p.disconnect();
    conns[0]!.emit('chat', { user: { id: '9' }, content: 'late' });
    expect(p.status()).toBe('idle');
    expect(events).toHaveLength(0);
  });
});

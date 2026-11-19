import { describe, expect, it, vi } from 'vitest';
import type { LiveEventOf } from '@livearena/shared';
import { Deduper } from '../src/pipeline/dedupe';
import { LikeAggregator } from '../src/pipeline/likeAggregator';
import { backoffDelay } from '../src/providers/backoff';

const like = (id: string, userId: string, count: number, totalLikes?: number): LiveEventOf<'like'> => ({
  type: 'like',
  id,
  ts: 0,
  source: 'tiktok',
  user: { id: userId, uniqueId: userId, nickname: userId },
  count,
  ...(totalLikes !== undefined ? { totalLikes } : {}),
});

describe('Deduper', () => {
  it('loại trùng trong cửa sổ 30s, cho qua sau khi hết cửa sổ', () => {
    const d = new Deduper(30_000);
    expect(d.isDuplicate('a', 0)).toBe(false);
    expect(d.isDuplicate('a', 29_000)).toBe(true);
    expect(d.isDuplicate('b', 29_000)).toBe(false);
    expect(d.isDuplicate('a', 61_000)).toBe(false);
  });

  it('dọn bộ nhớ các id cũ', () => {
    const d = new Deduper(1_000);
    for (let i = 0; i < 100; i++) d.isDuplicate(`id${i}`, 0);
    d.isDuplicate('x', 5_000);
    expect(d.size).toBe(1);
  });
});

describe('LikeAggregator', () => {
  it('gộp like cùng user trong 1 giây thành 1 event', () => {
    vi.useFakeTimers();
    try {
      const emit = vi.fn();
      const agg = new LikeAggregator(emit, 1_000);
      agg.push(like('1', 'u1', 5, 100));
      agg.push(like('2', 'u1', 3, 103));
      agg.push(like('3', 'u2', 1));
      expect(emit).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1_000);
      expect(emit).toHaveBeenCalledTimes(2);
      expect(emit.mock.calls[0]![0]).toMatchObject({ id: '1', count: 8, totalLikes: 103 });
      expect(emit.mock.calls[1]![0]).toMatchObject({ count: 1 });
      agg.push(like('4', 'u1', 2));
      vi.advanceTimersByTime(1_000);
      expect(emit).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('flushAll phát ngay phần đang chờ', () => {
    const emit = vi.fn();
    const agg = new LikeAggregator(emit, 1_000);
    agg.push(like('1', 'u1', 5));
    agg.flushAll();
    expect(emit).toHaveBeenCalledTimes(1);
  });
});

describe('backoffDelay', () => {
  const mid = () => 0.5; // jitter = 1.0
  it('tăng gấp đôi từ 1s và dừng ở 60s', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 10].map((a) => backoffDelay(a, {}, mid))).toEqual([
      1_000, 2_000, 4_000, 8_000, 16_000, 32_000, 60_000, 60_000, 60_000,
    ]);
  });

  it('jitter ±20% nhưng không dưới 1s, không quá 60s', () => {
    expect(backoffDelay(2, {}, () => 0)).toBe(3_200);
    expect(backoffDelay(2, {}, () => 1)).toBe(4_800);
    expect(backoffDelay(0, {}, () => 0)).toBe(1_000);
    expect(backoffDelay(6, {}, () => 1)).toBe(60_000);
  });
});

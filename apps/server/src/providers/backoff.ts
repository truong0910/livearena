export interface BackoffOptions {
  baseMs?: number;
  maxMs?: number;
}

/**
 * Exponential backoff + jitter ±20%: 1s, 2s, 4s, ... tối đa 60s.
 * attempt bắt đầu từ 0. random được inject để test.
 */
export function backoffDelay(
  attempt: number,
  opts: BackoffOptions = {},
  random: () => number = Math.random,
): number {
  const baseMs = opts.baseMs ?? 1_000;
  const maxMs = opts.maxMs ?? 60_000;
  const exp = Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt));
  const jittered = exp * (0.8 + random() * 0.4);
  return Math.round(Math.min(maxMs, Math.max(baseMs, jittered)));
}

import { timingSafeEqual } from 'node:crypto';

/** So sánh token theo thời gian hằng (tránh timing attack). */
export function tokenEquals(given: unknown, expected: string): boolean {
  if (typeof given !== 'string' || given.length === 0) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const LOOPBACK_ADDRS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Chỉ cho phép yêu cầu thực sự từ máy local: địa chỉ nguồn loopback VÀ Host header là localhost
 * (chặn tấn công DNS rebinding từ trang web lạ).
 */
export function isLocalRequest(remoteAddress: string | undefined, hostHeader: string | undefined): boolean {
  if (!remoteAddress || !LOOPBACK_ADDRS.has(remoteAddress)) return false;
  const host = (hostHeader ?? '').replace(/:\d+$/, '').toLowerCase();
  return LOOPBACK_HOSTS.has(host);
}

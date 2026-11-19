import type { FastifyInstance } from 'fastify';

/** Chỉ proxy ảnh từ CDN của TikTok. */
const ALLOWED_HOST_SUFFIXES = [
  '.tiktokcdn.com',
  '.tiktokcdn-us.com',
  '.tiktokcdn-eu.com',
  '.ibyteimg.com',
  '.byteimg.com',
  '.muscdn.com',
];
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);
const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 5_000;
const CACHE_MAX = 500;
const CACHE_TTL_MS = 3_600_000;

interface Cached {
  body: Buffer;
  type: string;
  at: number;
}

export function isAllowedImageUrl(raw: string): URL | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return null;
  const host = u.hostname.toLowerCase();
  return ALLOWED_HOST_SUFFIXES.some((s) => host.endsWith(s)) ? u : null;
}

/**
 * GET /img?url=... — proxy avatar/ảnh quà để overlay nạp vào texture WebGL cùng origin (tránh CORS).
 * Lỗi → 404, overlay tự vẽ avatar mặc định.
 */
export function registerImageProxy(app: FastifyInstance, fetchImpl: typeof fetch = fetch): void {
  const cache = new Map<string, Cached>();

  app.get('/img', async (req, reply) => {
    const raw = (req.query as { url?: unknown }).url;
    const url = typeof raw === 'string' ? isAllowedImageUrl(raw) : null;
    void reply
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Security-Policy', "default-src 'none'");
    if (!url) return reply.status(400).send({ error: 'URL ảnh không được phép' });

    const key = url.toString();
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
      return reply.header('Cache-Control', 'public, max-age=3600').type(hit.type).send(hit.body);
    }

    try {
      const res = await fetchImpl(key, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'follow' });
      const finalUrl = isAllowedImageUrl(res.url || key);
      const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
      const len = Number(res.headers.get('content-length') ?? 0);
      if (!res.ok || !finalUrl || !ALLOWED_TYPES.has(type) || len > MAX_BYTES) {
        throw new Error(`bad image ${res.status} ${type}`);
      }
      const body = Buffer.from(await res.arrayBuffer());
      if (body.length > MAX_BYTES) throw new Error('image too large');
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
      cache.set(key, { body, type, at: Date.now() });
      return reply.header('Cache-Control', 'public, max-age=3600').type(type).send(body);
    } catch (err) {
      req.log.debug({ err, url: key }, 'Proxy ảnh thất bại');
      return reply.status(404).send({ error: 'Không tải được ảnh' });
    }
  });
}

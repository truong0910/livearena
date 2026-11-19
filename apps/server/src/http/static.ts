import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';

/** Thư mục build của dashboard/overlay (cùng đường dẫn tương đối từ src/http lẫn dist/). */
export const DASHBOARD_DIST = fileURLToPath(new URL('../../dashboard/dist', resolveBase()));
export const OVERLAY_DIST = fileURLToPath(new URL('../../overlay/dist', resolveBase()));

/** src/http/static.ts → apps/server/src/ ; dist/index.js → apps/server/dist/ (đều cách apps/ hai cấp). */
function resolveBase(): string {
  const here = import.meta.url;
  return here.includes('/src/http/') ? new URL('../', here).href : here;
}

/**
 * Bản production: phục vụ dashboard tại / và overlay tại /overlay/ trên cùng một cổng.
 * Khi dev, Vite phục vụ hai app này nên thư mục dist có thể chưa tồn tại.
 */
export async function registerStatic(
  app: FastifyInstance,
  dashboardDir = DASHBOARD_DIST,
  overlayDir = OVERLAY_DIST,
) {
  const hasDashboard = existsSync(dashboardDir);
  const hasOverlay = existsSync(overlayDir);
  if (hasDashboard) await app.register(fastifyStatic, { root: dashboardDir, prefix: '/', wildcard: false });
  if (hasOverlay) {
    await app.register(fastifyStatic, {
      root: overlayDir,
      prefix: '/overlay/',
      decorateReply: !hasDashboard,
    });
  }
  app.setNotFoundHandler((req, reply) => {
    const path = req.url.split('?')[0] ?? '';
    if (req.method === 'GET' && hasOverlay && path.startsWith('/overlay/')) {
      return reply.sendFile('index.html', overlayDir);
    }
    if (req.method === 'GET' && hasDashboard && !path.startsWith('/api') && !path.startsWith('/ws')) {
      return reply.sendFile('index.html', dashboardDir);
    }
    return reply.status(404).send({ error: 'Không tìm thấy' });
  });
  return { hasDashboard, hasOverlay };
}

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

const emptyToUndefined = (v: unknown) => (v === '' ? undefined : v);

export const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(0).max(65535).default(4173),
  HOST: z.string().min(1).default('127.0.0.1'),
  SIGN_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  SIGN_API_BASE_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DB_PATH: z.string().min(1).default('./data/livearena.db'),
  /** Chỉ dùng khi dev: URL dashboard để in ra console. */
  DASHBOARD_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
});
export type AppConfig = z.infer<typeof EnvSchema>;

/** Nạp .env (thư mục hiện tại hoặc gốc repo) rồi validate biến môi trường. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  for (const candidate of ['.env', '../../.env']) {
    const p = resolve(process.cwd(), candidate);
    if (existsSync(p)) {
      process.loadEnvFile(p);
      break;
    }
  }
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Cấu hình .env không hợp lệ: ${msg}`);
  }
  return parsed.data;
}

export function isLoopbackHost(host: string): boolean {
  return host === '127.0.0.1' || host === 'localhost' || host === '::1';
}

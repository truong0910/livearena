import type { HubStatus, Settings } from '@livearena/shared';

const TOKEN_KEY = 'livearena.adminToken';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

let tokenPromise: Promise<string> | null = null;

/**
 * Lấy admin token: từ ?token= trên URL, localStorage, hoặc /api/bootstrap (chỉ khi mở trên chính máy chạy server).
 */
export function getToken(force = false): Promise<string> {
  if (tokenPromise && !force) return tokenPromise;
  tokenPromise = (async () => {
    const fromUrl = new URLSearchParams(location.search).get('token');
    if (fromUrl) {
      localStorage.setItem(TOKEN_KEY, fromUrl);
      history.replaceState(null, '', location.pathname);
      return fromUrl;
    }
    const saved = force ? null : localStorage.getItem(TOKEN_KEY);
    if (saved) return saved;
    const res = await fetch('/api/bootstrap');
    const body = (await res.json().catch(() => ({}))) as { adminToken?: string; error?: string };
    if (!res.ok || !body.adminToken) {
      throw new ApiError(
        res.status,
        body.error ?? 'Không lấy được quyền truy cập dashboard. Server đã chạy chưa?',
      );
    }
    localStorage.setItem(TOKEN_KEY, body.adminToken);
    return body.adminToken;
  })();
  tokenPromise.catch(() => (tokenPromise = null));
  return tokenPromise;
}

export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
  retried = false,
): Promise<T> {
  const token = await getToken();
  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
      headers: {
        'x-admin-token': token,
        ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
  } catch {
    throw new ApiError(0, 'Không kết nối được tới server LiveArena. Kiểm tra cửa sổ chạy "pnpm dev".');
  }
  if (res.status === 401 && !retried) {
    localStorage.removeItem(TOKEN_KEY);
    await getToken(true);
    return api<T>(path, init, true);
  }
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(res.status, body.error ?? `Lỗi ${res.status}`);
  return body;
}

export interface GameInfo {
  id: string;
  name: string;
  description: string;
  transparentByDefault: boolean;
  supportedActions: string[];
}

export interface AppState {
  status: HubStatus;
  overlayToken: string;
  settings: Settings;
  games: GameInfo[];
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

import { expect, type Page } from '@playwright/test';

export interface DebugState {
  fps: number;
  connection: string;
  state: Record<string, unknown>;
}

/** Đọc window.__LA_DEBUG__ mà overlay expose khi ?debug=1. */
export async function debugState(page: Page): Promise<DebugState> {
  return page.evaluate(() => {
    const d = window.__LA_DEBUG__ as unknown as DebugState | undefined;
    return d
      ? { fps: d.fps, connection: d.connection, state: d.state }
      : { fps: 0, connection: 'none', state: {} };
  });
}

/** Gọi API simulator bằng admin token mà dashboard đã lưu. */
export async function simulate(page: Page, body: Record<string, unknown>, times = 1): Promise<void> {
  await page.evaluate(
    async ({ body, times }) => {
      const token = localStorage.getItem('livearena.adminToken')!;
      for (let i = 0; i < times; i++) {
        const r = await fetch('/api/simulate', {
          method: 'POST',
          headers: { 'x-admin-token': token, 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!r.ok) throw new Error(`simulate ${r.status}`);
      }
    },
    { body, times },
  );
}

/** Mở màn Overlay trên dashboard và lấy URL overlay của game. */
export async function overlayUrl(page: Page, gameName: string): Promise<string> {
  await page.getByRole('button', { name: 'Overlay' }).click();
  const input = page.getByLabel(`URL overlay ${gameName}`);
  await expect(input).toHaveValue(/token=/);
  return input.inputValue();
}

declare global {
  interface Window {
    __LA_DEBUG__?: Record<string, unknown>;
  }
}

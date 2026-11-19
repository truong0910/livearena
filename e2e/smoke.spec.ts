import { expect, test } from '@playwright/test';
import { debugState, overlayUrl, simulate } from './helpers';

test.describe('LiveArena smoke', () => {
  test('dashboard → simulator → dance-floor: lên sàn, pháo hoa, bùng nổ, reload giữ trạng thái', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'LiveArena' })).toBeVisible();
    await expect(page.getByText('Server OK')).toBeVisible();

    const url = await overlayUrl(page, 'Sàn Nhảy LIVE');
    const overlay = await context.newPage();
    await overlay.goto(`${url}&debug=1`);
    await expect.poll(async () => (await debugState(overlay)).connection, { timeout: 15_000 }).toBe('open');

    // Bắn bình luận từ màn Giả lập (bấm nút thật trên UI)
    await page.getByRole('button', { name: 'Giả lập' }).click();
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Bình luận', exact: true }).click();
    await expect
      .poll(async () => (await debugState(overlay)).state.players as number)
      .toBeGreaterThanOrEqual(1);

    // Tặng quà lớn → pháo hoa + spotlight
    await page.getByRole('button', { name: 'Tặng quà lớn' }).click();
    await expect
      .poll(async () => (await debugState(overlay)).state.bursts as number)
      .toBeGreaterThanOrEqual(1);

    // Đủ like (mặc định 500 năng lượng) → BÙNG NỔ
    await simulate(page, { kind: 'like', count: 600 });
    await expect.poll(async () => (await debugState(overlay)).state.booming).toBe(true);

    // Reload overlay (như reload OBS) → snapshot giữ trạng thái
    const before = (await debugState(overlay)).state.players as number;
    await overlay.reload();
    await expect
      .poll(async () => (await debugState(overlay)).state.players as number, { timeout: 15_000 })
      .toBe(before);
  });

  test('combo 50 Rose → đúng 1 thông báo ×50 trên overlay alerts', async ({ page, context }) => {
    await page.goto('/');
    const url = await overlayUrl(page, 'Thông báo');
    const overlay = await context.newPage();
    await overlay.goto(`${url}&debug=1`);
    await expect.poll(async () => (await debugState(overlay)).connection, { timeout: 15_000 }).toBe('open');
    await simulate(page, { kind: 'combo', count: 50 });
    await expect.poll(async () => (await debugState(overlay)).state.alertsShown).toBe(1);
    await overlay.waitForTimeout(1000);
    const s = (await debugState(overlay)).state;
    expect(s.alertsShown).toBe(1);
    expect(s.alertQueue).toBe(0);

    await page.getByRole('button', { name: 'Sự kiện' }).click();
    await expect(page.getByTestId('event-feed')).toContainText('Rose ×50');
  });

  test('bình luận chứa <script> không thực thi trên dashboard lẫn overlay', async ({ page, context }) => {
    const dialogs: string[] = [];
    page.on('dialog', (d) => {
      dialogs.push(d.message());
      void d.dismiss();
    });
    await page.goto('/');
    const url = await overlayUrl(page, 'Thông báo');
    const overlay = await context.newPage();
    overlay.on('dialog', (d) => {
      dialogs.push(d.message());
      void d.dismiss();
    });
    await overlay.goto(`${url}&debug=1`);
    await expect.poll(async () => (await debugState(overlay)).connection, { timeout: 15_000 }).toBe('open');

    const payload = '<script>alert("xss")</script><img src=x onerror=alert("xss2")>';
    await page.getByRole('button', { name: 'Giả lập' }).click();
    await page.getByLabel('Nội dung bình luận').fill(payload);
    await page.getByRole('button', { name: 'Gửi' }).click();
    await page.getByRole('button', { name: 'Sự kiện' }).click();
    await expect(page.getByTestId('event-feed')).toContainText('<script>alert("xss")</script>');
    await expect
      .poll(async () => (await debugState(overlay)).state.chatsOnScreen as number)
      .toBeGreaterThanOrEqual(1);
    await page.waitForTimeout(500);
    expect(dialogs).toEqual([]);
    expect(await page.locator('img[src="x"]').count()).toBe(0);
  });
});

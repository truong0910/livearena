import { expect, test } from '@playwright/test';
import { debugState, overlayUrl, simulate } from './helpers';

/**
 * Đo FPS với 150 nhân vật + pháo hoa liên tục.
 * Trên CI/headless, WebGL thường chạy bằng phần mềm (SwiftShader) nên FPS không đại diện cho máy thật:
 * test chỉ in số đo, và chỉ bắt buộc ≥ 55fps khi đặt LA_PERF_STRICT=1 (chạy trên máy có GPU).
 */
test('150 nhân vật + 20 pháo hoa đồng thời', async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  // Tăng giới hạn tần suất để đổ đầy sàn nhanh.
  await page.evaluate(async () => {
    const token = localStorage.getItem('livearena.adminToken')!;
    const h = { 'x-admin-token': token, 'content-type': 'application/json' };
    const s = await fetch('/api/settings', { headers: { 'x-admin-token': token } }).then((r) => r.json());
    await fetch('/api/settings', {
      method: 'PUT',
      headers: h,
      body: JSON.stringify({ ...s, maxActionsPerSec: 200 }),
    });
  });
  const url = await overlayUrl(page, 'Sàn Nhảy LIVE');
  const overlay = await context.newPage();
  await overlay.goto(`${url}&debug=1`);
  await expect.poll(async () => (await debugState(overlay)).connection, { timeout: 15_000 }).toBe('open');

  await simulate(page, { kind: 'chat', text: 'hi' }, 900);
  await expect
    .poll(async () => (await debugState(overlay)).state.players as number, { timeout: 60_000 })
    .toBeGreaterThanOrEqual(150);

  // Cho chế độ chất lượng thích ứng thời gian hạ độ phân giải trên GPU yếu trước khi đo.
  await overlay.bringToFront();
  await simulate(page, { kind: 'gift', count: 50 }, 20);
  await overlay.waitForTimeout(9000);
  const quality = await overlay.evaluate(() => (window.__LA_DEBUG__ as { quality?: number }).quality ?? 1);
  // Tab nền bị trình duyệt giảm tốc requestAnimationFrame → giữ overlay ở phía trước khi đo.
  await overlay.bringToFront();
  const samples: number[] = [];
  for (let i = 0; i < 6; i++) {
    // Bắn từ tab dashboard: overlay chỉ nhận action qua WS như khi live thật.
    await simulate(page, { kind: 'gift', count: 50 }, 20); // 20 pháo hoa mỗi đợt
    // Đếm khung hình thật trong 1 giây khi pháo hoa đang bay (chính xác hơn ảnh chụp ticker.FPS).
    samples.push(
      await overlay.evaluate(
        () =>
          new Promise<number>((res) => {
            let n = 0;
            const t0 = performance.now();
            const f = () => {
              n++;
              if (performance.now() - t0 < 1000) requestAnimationFrame(f);
              else res((n * 1000) / (performance.now() - t0));
            };
            requestAnimationFrame(f);
          }),
      ),
    );
  }
  const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
  const min = Math.min(...samples);
  const line = `players=150 quality=${quality} fps=[${samples.map((s) => s.toFixed(1)).join(', ')}] avg=${avg.toFixed(1)} min=${min.toFixed(1)}`;
  console.log(`[perf] ${line}`);
  test.info().annotations.push({ type: 'fps', description: line });
  // Tiêu chí nghiệm thu: FPS trung bình ≥ 55 khi đang mưa pháo hoa (min chỉ ghi lại để theo dõi giật cục).
  if (process.env.LA_PERF_STRICT === '1') expect(avg).toBeGreaterThanOrEqual(55);
});

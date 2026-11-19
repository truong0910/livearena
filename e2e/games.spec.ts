import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { debugState, overlayUrl, simulate } from './helpers';

const shot = async (p: Page, name: string) => {
  if (process.env.LA_SHOTS === '1') await p.screenshot({ path: `.impeccable/review/game-${name}.png` });
};

async function openGame(page: Page, context: BrowserContext, name: string) {
  await page.goto('/');
  const url = await overlayUrl(page, name);
  const overlay = await context.newPage();
  await overlay.setViewportSize({ width: 540, height: 960 });
  await overlay.goto(`${url}&debug=1`);
  await expect.poll(async () => (await debugState(overlay)).connection, { timeout: 15_000 }).toBe('open');
  return overlay;
}

test('Kéo Co: bình luận 1/2 vào đội, like kéo dây, đủ chênh lệch thì một đội thắng', async ({
  page,
  context,
}) => {
  const o = await openGame(page, context, 'Kéo Co Đỏ – Xanh');
  await simulate(page, { kind: 'chat', text: '1' }, 3);
  await simulate(page, { kind: 'chat', text: '2' }, 3);
  await expect.poll(async () => (await debugState(o)).state.members as number).toBeGreaterThanOrEqual(2);
  await simulate(page, { kind: 'like', count: 120 }, 3);
  await expect
    .poll(async () => {
      const s = (await debugState(o)).state;
      return (s.red as number) + (s.blue as number);
    })
    .toBeGreaterThan(0);
  await o.waitForTimeout(800);
  await shot(o, 'tug-of-war');
  // Quà lớn (≥ 1000 kim cương × 5 điểm) luôn vượt mọi chênh lệch hiện có → chắc chắn có đội thắng,
  // bất kể người tặng (ngẫu nhiên) thuộc đội nào.
  await simulate(page, { kind: 'bigGift' });
  await expect.poll(async () => (await debugState(o)).state.wins as number).toBeGreaterThanOrEqual(1);
  await o.waitForTimeout(600);
  await shot(o, 'tug-of-war-win');
});

test('Đua Tim: bình luận vào đường đua, like chạy, về đích thì thắng vòng', async ({ page, context }) => {
  const o = await openGame(page, context, 'Đua Tim');
  await simulate(page, { kind: 'chat', text: 'đua nào' }, 8);
  await expect.poll(async () => (await debugState(o)).state.lanes as number).toBeGreaterThanOrEqual(2);
  for (let i = 0; i < 6; i++) await simulate(page, { kind: 'like', count: 20 + i * 15 });
  await expect
    .poll(async () => ((await debugState(o)).state.leader as { score: number } | null)?.score ?? 0)
    .toBeGreaterThan(0);
  await o.waitForTimeout(800);
  await shot(o, 'heart-race');
  await simulate(page, { kind: 'like', count: 600 });
  await expect.poll(async () => (await debugState(o)).state.wins as number).toBeGreaterThanOrEqual(1);
});

test('Vòng Quay: quà → quay, dừng đúng ô server chọn', async ({ page, context }) => {
  const o = await openGame(page, context, 'Vòng Quay May Mắn');
  await simulate(page, { kind: 'gift' });
  await expect.poll(async () => (await debugState(o)).state.spinning).toBe(true);
  await o.waitForTimeout(1500);
  await shot(o, 'lucky-wheel-spin');
  await expect.poll(async () => (await debugState(o)).state.lastResult, { timeout: 10_000 }).not.toBeNull();
  const s = (await debugState(o)).state;
  expect(s.underPointer).toBe(s.lastIndex);
  await shot(o, 'lucky-wheel-result');
});

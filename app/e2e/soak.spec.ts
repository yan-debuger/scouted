import { expect, test } from '@playwright/test';
import { hook, playFlick, playReaction, playTrack } from './play';

// Booth soak: many back-to-back players in one page, no reloads. Checks for console errors,
// heap growth and that the board keeps counting. SOAK_RUNS=50 npx playwright test soak
const RUNS = Number(process.env.SOAK_RUNS ?? 5);

test(`soak: ${RUNS} consecutive players without reload`, async ({ page }) => {
  test.setTimeout(RUNS * 30_000 + 30_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/?seed=11&fast=1&mute=1&nosw=1');
  await page.waitForFunction(() => (window as any).__scouted && document.body.classList.contains('ready'));
  const heap = () => page.evaluate(() => (performance as any).memory?.usedJSHeapSize ?? 0);
  let firstHeap = 0;
  for (let i = 0; i < RUNS; i++) {
    await page.waitForFunction(() => (window as any).__scouted.phase() === 'attract');
    await page.waitForTimeout(650);
    await page.mouse.click(700, 400);
    await page.waitForFunction(() => (window as any).__scouted.stage() === 'reaction');
    await playReaction(page);
    await page.waitForFunction(() => (window as any).__scouted.stage() === 'flick');
    await playFlick(page);
    await page.waitForFunction(() => (window as any).__scouted.stage() === 'track');
    await playTrack(page);
    await page.waitForFunction(() => (window as any).__scouted.phase() === 'results');
    if (i % 2) await page.getByRole('button', { name: 'NEXT PLAYER' }).click();
    else {
      // Regression: Enter on the card must return to attract, not start a run for nobody.
      await page.keyboard.press('Enter');
      await page.waitForTimeout(300);
      expect(await hook(page, 'phase')).toBe('attract');
    }
    if (i === 0) firstHeap = await heap();
  }
  const count = await page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('scouted.board.'))!)!).length);
  expect(count).toBe(RUNS);
  expect(errors).toEqual([]);
  const lastHeap = await heap();
  console.log(`heap after run 1: ${(firstHeap / 1e6).toFixed(1)} MB, after run ${RUNS}: ${(lastHeap / 1e6).toFixed(1)} MB`);
  if (firstHeap) expect(lastHeap - firstHeap).toBeLessThan(25e6);
  expect(await hook(page, 'phase')).toBe('attract');
});

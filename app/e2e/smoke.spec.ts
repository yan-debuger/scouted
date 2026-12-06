import { expect, test, type Page } from '@playwright/test';

type Probe = { state: string; x?: number; y?: number; r?: number } | null;
const hook = <T>(page: Page, fn: string) => page.evaluate((f) => (window as any).__scouted[f](), fn) as Promise<T>;

async function playReaction(page: Page) {
  while ((await hook<string | null>(page, 'stage')) === 'reaction') {
    const p = await hook<Probe>(page, 'probe');
    if (p?.state === 'signal') await page.mouse.click(800, 450);
    await page.waitForTimeout(16);
  }
}

async function playFlick(page: Page) {
  while ((await hook<string | null>(page, 'stage')) === 'flick') {
    const p = await hook<Probe>(page, 'probe');
    if (p?.state === 'target' && p.x !== undefined && p.y !== undefined) {
      await page.mouse.move(p.x + 3, p.y + 2, { steps: 4 });
      await page.mouse.down(); await page.mouse.up();
    }
    await page.waitForTimeout(16);
  }
}

async function playTrack(page: Page) {
  let pressed = false;
  while ((await hook<string | null>(page, 'stage')) === 'track') {
    const p = await hook<Probe>(page, 'probe');
    if (p?.x !== undefined && p.y !== undefined) {
      await page.mouse.move(p.x, p.y);
      if (!pressed) { await page.mouse.down(); pressed = true; }
    }
    await page.waitForTimeout(8);
  }
  if (pressed) await page.mouse.up();
}

test('full booth loop: attract → three drills → scout card → PNG → reset → live board', async ({ page, context }) => {
  // Board window first, so we prove the live (BroadcastChannel) update path.
  const board = await context.newPage();
  await board.goto('/?board=1&nosw=1');
  await board.waitForFunction(() => typeof (window as any).__board === 'function');
  const before = await board.evaluate(() => (window as any).__board().count);

  await page.goto('/?seed=7&fast=1&mute=1&nosw=1');
  await page.waitForFunction(() => (window as any).__scouted && document.body.classList.contains('ready'));
  expect(await hook(page, 'phase')).toBe('attract');
  await page.screenshot({ path: 'test-results/01-attract.png' });

  await page.waitForTimeout(700); // attract ignores clicks for 600 ms after entering
  await page.mouse.click(800, 450);
  await page.waitForFunction(() => (window as any).__scouted.stage() === 'reaction');
  await playReaction(page);
  await page.waitForFunction(() => (window as any).__scouted.stage() === 'flick');
  await page.screenshot({ path: 'test-results/02-flick.png' });
  await playFlick(page);
  await page.waitForFunction(() => (window as any).__scouted.stage() === 'track');
  await playTrack(page);

  await page.waitForFunction(() => (window as any).__scouted.phase() === 'results');
  const report = await hook<any>(page, 'report');
  expect(report.reactionMs).toBeGreaterThan(0);
  expect(report.flickAcc).toBeGreaterThan(0.8);
  expect(report.trackPct).toBeGreaterThan(0.5);
  expect(report.overall).toBeGreaterThan(0);
  expect(['ENTRY FRAGGER', 'SNIPER', 'ANCHOR', 'FLEX']).toContain(report.role);
  await expect(page.locator('.results')).toBeVisible();

  // Sign the card: J, B, then keyboard 'Z'
  const letters = page.locator('.letter');
  for (let i = 0; i < 10; i++) await letters.nth(0).click();
  await letters.nth(1).click(); await letters.nth(1).click();
  await page.locator('.slot').nth(2).locator('.arrow').first().click(); // ▲ from blank → last char
  const entry = await hook<any>(page, 'entry');
  const stored = await page.evaluate((id) => {
    const k = Object.keys(localStorage).find((x) => x.startsWith('scouted.board.'))!;
    return JSON.parse(localStorage.getItem(k)!).find((e: any) => e.id === id);
  }, entry.id);
  expect(stored.name).toBe('JB9');
  await page.screenshot({ path: 'test-results/03-results.png' });

  // Card canvas actually has pixels (not blank paper)
  const inked = await page.evaluate(() => {
    const c = document.querySelector('.results canvas') as HTMLCanvasElement;
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let dark = 0; for (let i = 0; i < d.length; i += 4 * 97) if (d[i] < 60) dark++;
    return dark;
  });
  expect(inked).toBeGreaterThan(200);

  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /SAVE CARD/ }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^scouted-jb9-\d+\.png$/);
  await dl.saveAs('test-results/card.png');

  // Live board updated without reload
  await board.waitForFunction((n) => (window as any).__board().count === n + 1, before);
  const top = await board.evaluate(() => (window as any).__board().top);
  expect(top.join(',')).toContain('JB9');
  await board.screenshot({ path: 'test-results/04-board.png' });

  // Idle timeout (4 s in fast mode) hands the booth back to attract
  await page.waitForFunction(() => (window as any).__scouted.phase() === 'attract', null, { timeout: 10_000 });
  await expect(page.locator('.results')).toBeHidden();
  expect(await hook(page, 'report')).toBeNull();
});

import { expect, test } from '@playwright/test';
import { hook, playFlick, playReaction } from './play';

// A judge in a browser window on a laptop: window smaller than the screen, TRACKPAD MODE switched on.
test.use({ viewport: { width: 1280, height: 720 }, screen: { width: 1920, height: 1080 } });

test('TRACKPAD MODE + windowed run: no-hold tracking, W/TP marks on card, board and QR link; resets for the next player', async ({ page, context }) => {
  const board = await context.newPage();
  await board.goto('/?board=1&nosw=1');
  await board.waitForFunction(() => typeof (window as any).__board === 'function');

  await page.goto('/?seed=5&fast=1&mute=1&nosw=1');
  await page.waitForFunction(() => (window as any).__scouted && document.body.classList.contains('ready'));
  const tp = page.getByRole('button', { name: /TRACKPAD MODE/ });
  await expect(tp).toHaveText('TRACKPAD MODE · OFF');
  await tp.click();
  await expect(tp).toHaveText('TRACKPAD MODE · ON');
  await expect(tp).toHaveAttribute('aria-pressed', 'true');

  await page.waitForTimeout(700);
  await page.mouse.click(900, 600);
  await page.waitForFunction(() => (window as any).__scouted.stage() === 'reaction');
  await playReaction(page);
  await page.waitForFunction(() => (window as any).__scouted.stage() === 'flick');
  await playFlick(page);
  await page.waitForFunction(() => (window as any).__scouted.stage() === 'track');
  // Track by moving only: never press the button.
  while ((await hook<string | null>(page, 'stage')) === 'track') {
    const p = await hook<any>(page, 'probe');
    if (p?.x !== undefined) await page.mouse.move(p.x, p.y);
    await page.waitForTimeout(8);
  }
  await page.waitForFunction(() => (window as any).__scouted.phase() === 'results');

  const report = await hook<any>(page, 'report');
  expect(report.trackPct).toBeGreaterThan(0.5);
  const entry = await hook<any>(page, 'entry');
  expect(entry.flags).toEqual(['W', 'TP']);
  await expect.poll(() => board.evaluate(() => (window as any).__board().count)).toBeGreaterThan(0);

  // The QR link is always there (offline too) and, from a local build, points at the deployed build.
  const link = await hook<string>(page, 'cardLink');
  expect(link.startsWith('https://yan-debuger.github.io/scouted/#c=')).toBe(true);
  const phone = await context.newPage();
  await phone.goto('/?nosw=1' + link.slice(link.indexOf('#')));
  await expect(phone.locator('canvas')).toBeVisible();
  await page.screenshot({ path: 'test-results/trackpad-card.png' });
  await board.screenshot({ path: 'test-results/trackpad-board.png' });

  // Idle timeout on the card screen = player walked away: the switch goes back to OFF.
  await page.waitForFunction(() => (window as any).__scouted.phase() === 'attract', null, { timeout: 10_000 });
  await expect(tp).toHaveText('TRACKPAD MODE · OFF');
});

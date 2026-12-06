import { test } from '@playwright/test';
import { hook, playFlick, playReaction, playTrack } from './play';

// Layout check at common booth resolutions. LAYOUTS=1 npx playwright test layouts
test.skip(!process.env.LAYOUTS, 'set LAYOUTS=1');
for (const [w, h] of [[1366, 768], [1920, 1080], [2560, 1440], [1280, 1024]] as const) {
  test(`layout ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/?fast=1&mute=1&nosw=1&seed=5');
    await page.evaluate(() => {
      const d = new Date(); const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      localStorage.setItem('scouted.board.' + day, JSON.stringify([{ id: 'a', name: 'KAI', overall: 81, reaction: 85, flick: 80, track: 77, reactionMs: 190, flickMs: 480, flickAcc: 0.92, trackPct: 0.74, role: 'ENTRY FRAGGER', tier: '', ts: 1 }]));
    });
    await page.reload();
    await page.waitForFunction(() => (window as any).__scouted && document.body.classList.contains('ready'));
    await page.waitForTimeout(800);
    await page.screenshot({ path: `test-results/layout-${w}x${h}-attract.png` });
    await page.mouse.click(w / 2, h / 2);
    await page.waitForFunction(() => (window as any).__scouted.stage() === 'reaction');
    await playReaction(page);
    await page.waitForFunction(() => (window as any).__scouted.stage() === 'flick');
    await playFlick(page);
    await page.waitForFunction(() => (window as any).__scouted.stage() === 'track');
    await playTrack(page);
    await page.waitForFunction(() => (window as any).__scouted.phase() === 'results');
    await page.waitForTimeout(1400);
    await page.screenshot({ path: `test-results/layout-${w}x${h}-results.png` });
    void hook;
  });
}

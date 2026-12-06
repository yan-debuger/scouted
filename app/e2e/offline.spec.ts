import { expect, test } from '@playwright/test';

// PWA: after one online visit, the game and the board must load with the network gone.
test('works offline after first load (service worker)', async ({ page, context }) => {
  await page.goto('/');
  await page.waitForFunction(async () => {
    const r = await navigator.serviceWorker?.getRegistration();
    return !!r?.active;
  }, null, { timeout: 30_000 });
  await page.reload(); // let the SW control the page
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  const res = await page.reload();
  expect(res?.fromServiceWorker()).toBe(true);
  await page.waitForFunction(() => (window as any).__scouted && document.body.classList.contains('ready'));
  expect(await page.evaluate(() => (window as any).__scouted.phase())).toBe('attract');
  const board = await context.newPage();
  const bres = await board.goto('/?board=1');
  expect(bres?.fromServiceWorker()).toBe(true);
  await board.waitForFunction(() => typeof (window as any).__board === 'function');
  await context.setOffline(false);
});

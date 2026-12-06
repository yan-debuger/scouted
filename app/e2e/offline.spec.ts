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
  // One more online load with the SW in control from the start, the way a booth opens the page a second time:
  // this is the load whose theme.json fetch lands in the runtime cache.
  await page.reload();
  await page.waitForFunction(() => document.body.classList.contains('ready'));
  await context.setOffline(true);
  const res = await page.reload();
  expect(res?.fromServiceWorker()).toBe(true);
  await page.waitForFunction(() => (window as any).__scouted && document.body.classList.contains('ready'));
  expect(await page.evaluate(() => (window as any).__scouted.phase())).toBe('attract');
  // theme.json is runtime-cached (network first): the copy fetched on the second online load answers offline.
  expect(await page.evaluate(async () => (await fetch('./theme.json')).ok)).toBe(true);
  const board = await context.newPage();
  const bres = await board.goto('/?board=1');
  expect(bres?.fromServiceWorker()).toBe(true);
  await board.waitForFunction(() => typeof (window as any).__board === 'function');
  await context.setOffline(false);
});

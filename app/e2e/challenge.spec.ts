import { expect, test } from '@playwright/test';
import { hook, playDrills } from './play';

test('challenge link: phone card offers it, the game shows the target and the outcome', async ({ page, context }) => {
  // Phone card page: the button carries initials and score only.
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?seed=3&fast=1&mute=1&nosw=1');
  await page.waitForFunction(() => (window as any).__scouted && document.body.classList.contains('ready'));
  await page.waitForTimeout(700); await page.mouse.click(800, 450);
  await playDrills(page);
  const link = await hook<string>(page, 'cardLink');
  const phone = await context.newPage();
  await phone.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true }); }); // desktop path: copy the link
  await phone.goto('/?nosw=1' + link.slice(link.indexOf('#')));
  await phone.getByRole('button', { name: 'CHALLENGE A FRIEND' }).click();
  await expect(phone.getByRole('button', { name: 'LINK COPIED' })).toBeVisible();
  const shared = await phone.evaluate(() => navigator.clipboard.readText());
  const overall = (await hook<any>(page, 'report')).overall;
  expect(shared).toBe(`https://yan-debuger.github.io/scouted/?vs=-${overall}`);

  // A friend opens a challenge: the start screen names the target and the card screen says how it went.
  const friend = await context.newPage();
  await friend.goto('/?seed=3&fast=1&mute=1&nosw=1&vs=ZZZ-100');
  await friend.waitForFunction(() => (window as any).__scouted && document.body.classList.contains('ready'));
  await friend.waitForTimeout(700); await friend.mouse.click(800, 450);
  await playDrills(friend);
  await expect(friend.locator('.rank .vs')).toHaveText("ZZZ's 100 still stands");
});

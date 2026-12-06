import { test } from '@playwright/test';
import { hook } from './play';

// Captures real-speed screenshots of every screen for the README / submission.
// Run: npx playwright test screens   (writes ../docs/screens/*.png)
const OUT = '../docs/screens';
test.skip(!process.env.SCREENS, 'set SCREENS=1 to capture');

test('capture screens', async ({ page, context }) => {
  test.setTimeout(180_000);
  // Seed a believable board so attract + board screens are not empty.
  await page.goto('/?nosw=1&mute=1');
  await page.evaluate(() => {
    const d = new Date(); const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const roles = ['ENTRY FRAGGER', 'SNIPER', 'ANCHOR', 'FLEX'];
    const names = ['KAI', 'MRZ', 'JNX', 'OLI', 'R3D', 'SKY', 'VEX', 'NOA', 'TAZ', 'EMI', 'ZED', 'PIP'];
    const list = names.map((n, i) => {
      const o = 88 - i * 5 - (i % 3);
      return { id: 'seed' + i, name: n, overall: o, reaction: o + 3 - (i % 4) * 2, flick: o - 2 + (i % 3) * 3, track: o - (i % 2) * 6,
        reactionMs: 182 + i * 9, flickMs: 455 + i * 22, flickAcc: 0.95 - i * 0.02, trackPct: 0.8 - i * 0.03, role: roles[i % 4], tier: '', ts: Date.now() - i * 60000 };
    });
    localStorage.setItem('scouted.board.' + day, JSON.stringify(list));
  });
  await page.reload();
  await page.waitForFunction(() => (window as any).__scouted && document.body.classList.contains('ready'));
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/attract.png` });

  await page.mouse.click(800, 450);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/intro.png` });
  await page.waitForFunction(() => (window as any).__scouted.stage() === 'reaction');
  let shotSignal = false, shotWait = false;
  while ((await hook(page, 'stage')) === 'reaction') {
    const p: any = await hook(page, 'probe');
    if (p?.state === 'wait' && !shotWait) { await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/reaction-wait.png` }); shotWait = true; }
    if (p?.state === 'signal') {
      if (!shotSignal) { await page.screenshot({ path: `${OUT}/reaction-signal.png` }); shotSignal = true; }
      await page.waitForTimeout(170 + Math.random() * 60);
      await page.mouse.click(800, 450);
    }
    await page.waitForTimeout(10);
  }
  await page.waitForFunction(() => (window as any).__scouted.stage() === 'flick');
  let n = 0;
  while ((await hook(page, 'stage')) === 'flick') {
    const p: any = await hook(page, 'probe');
    if (p?.state === 'target') {
      await page.waitForTimeout(220);
      await page.mouse.move(p.x + 4, p.y - 3, { steps: 6 });
      if (n === 5) await page.screenshot({ path: `${OUT}/flick.png` });
      await page.mouse.down(); await page.mouse.up();
      if (n === 6) { await page.waitForTimeout(60); await page.screenshot({ path: `${OUT}/flick-hit.png` }); }
      n++;
    }
    await page.waitForTimeout(10);
  }
  await page.waitForFunction(() => (window as any).__scouted.stage() === 'track');
  let pressed = false; let t0 = Date.now(); let shot = false;
  while ((await hook(page, 'stage')) === 'track') {
    const p: any = await hook(page, 'probe');
    if (p?.x !== undefined) {
      const lag = Math.sin((Date.now() - t0) / 400) * p.r * 0.6;
      await page.mouse.move(p.x + lag, p.y);
      if (!pressed) { await page.mouse.down(); pressed = true; }
      if (!shot && Date.now() - t0 > 5000) { await page.screenshot({ path: `${OUT}/track.png` }); shot = true; }
    }
    await page.waitForTimeout(8);
  }
  await page.mouse.up();
  await page.waitForFunction(() => (window as any).__scouted.phase() === 'results');
  const letters = page.locator('.letter');
  for (let i = 0; i < 2; i++) await letters.nth(0).click();
  for (let i = 0; i < 4; i++) await letters.nth(1).click();
  for (let i = 0; i < 25; i++) await letters.nth(2).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/results.png` });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /SAVE CARD/ }).click()]);
  await dl.saveAs(`${OUT}/card.png`);

  const board = await context.newPage();
  await board.goto('/?board=1&nosw=1');
  await board.waitForTimeout(1500);
  await board.screenshot({ path: `${OUT}/board.png` });
});

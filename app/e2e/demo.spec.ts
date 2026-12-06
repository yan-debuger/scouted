import { test, type Page } from '@playwright/test';
import { hook } from './play';

// Records a draft demo video of one real-speed run with human-like input.
// Run: DEMO=1 npx playwright test demo   → ../docs/demo/*.webm
test.skip(!process.env.DEMO, 'set DEMO=1 to record');

async function seedBoard(page: Page) {
  await page.evaluate(() => {
    const d = new Date(); const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const roles = ['ENTRY FRAGGER', 'SNIPER', 'ANCHOR', 'FLEX'];
    const names = ['KAI', 'MRZ', 'JNX', 'OLI', 'R3D', 'SKY', 'VEX', 'NOA', 'TAZ'];
    localStorage.setItem('scouted.board.' + day, JSON.stringify(names.map((n, i) => {
      const o = 84 - i * 6;
      return { id: 's' + i, name: n, overall: o, reaction: o + 2, flick: o - 3 + (i % 3) * 3, track: o - (i % 2) * 5, reactionMs: 188 + i * 11, flickMs: 470 + i * 25, flickAcc: 0.94 - i * 0.03, trackPct: 0.79 - i * 0.04, role: roles[i % 4], tier: '', ts: Date.now() - i * 90000 };
    })));
  });
}

const sleep = (page: Page, ms: number) => page.waitForTimeout(ms);
let mx = 800, my = 450;
async function glide(page: Page, x: number, y: number, ms: number) {
  const steps = Math.max(4, Math.round(ms / 16));
  const x0 = mx, y0 = my;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, e = 1 - Math.pow(1 - t, 3);
    mx = x0 + (x - x0) * e; my = y0 + (y - y0) * e;
    await page.mouse.move(mx, my);
    await sleep(page, ms / steps);
  }
}

test('record demo', async ({ browser }) => {
  test.setTimeout(240_000);
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, screen: { width: 1600, height: 900 }, recordVideo: { dir: '../docs/demo', size: { width: 1600, height: 900 } } });
  const page = await ctx.newPage();
  await page.goto('/?nosw=1&mute=1&seed=42');
  await seedBoard(page);
  await page.reload();
  await page.waitForFunction(() => (window as any).__scouted && document.body.classList.contains('ready'));
  await page.mouse.move(mx, my);
  await sleep(page, 3500);
  await glide(page, 340, 510, 500);
  await page.mouse.down(); await page.mouse.up();

  await page.waitForFunction(() => (window as any).__scouted.stage() === 'reaction');
  while ((await hook(page, 'stage')) === 'reaction') {
    const p: any = await hook(page, 'probe');
    if (p?.state === 'signal') { await sleep(page, 175 + Math.random() * 70); await page.mouse.down(); await page.mouse.up(); }
    await sleep(page, 8);
  }
  await page.waitForFunction(() => (window as any).__scouted.stage() === 'flick');
  let i = 0;
  while ((await hook(page, 'stage')) === 'flick') {
    const p: any = await hook(page, 'probe');
    if (p?.state === 'target') {
      await sleep(page, 90 + Math.random() * 60);
      const miss = i === 4; // one honest miss for realism
      await glide(page, p.x + (miss ? p.r * 2.2 : (Math.random() - 0.5) * p.r * 0.9), p.y + (Math.random() - 0.5) * p.r * 0.9, 170 + Math.random() * 90);
      await page.mouse.down(); await page.mouse.up();
      if (miss) { await glide(page, p.x, p.y, 90); await page.mouse.down(); await page.mouse.up(); }
      i++;
    }
    await sleep(page, 8);
  }
  await page.waitForFunction(() => (window as any).__scouted.stage() === 'track');
  let pressed = false; const t0 = Date.now();
  while ((await hook(page, 'stage')) === 'track') {
    const p: any = await hook(page, 'probe');
    if (p?.x !== undefined) {
      const wob = Math.sin((Date.now() - t0) / 230) * p.r * 0.8;
      mx += (p.x + wob - mx) * 0.55; my += (p.y - my) * 0.55;
      await page.mouse.move(mx, my);
      if (!pressed && Date.now() - t0 > 500) { await page.mouse.down(); pressed = true; }
    }
    await sleep(page, 10);
  }
  if (pressed) await page.mouse.up();
  await page.waitForFunction(() => (window as any).__scouted.phase() === 'results');
  await sleep(page, 2200);
  const letters = page.locator('.letter');
  for (const [slot, n] of [[0, 12], [1, 14], [2, 23]] as const) {
    const box = await letters.nth(slot).boundingBox();
    await glide(page, box!.x + box!.width / 2, box!.y + box!.height / 2, 250);
    for (let k = 0; k < n; k++) { await page.mouse.down(); await page.mouse.up(); await sleep(page, 45); }
  }
  await sleep(page, 2500);
  await page.close();

  // Board screen, separately recorded
  const bpage = await ctx.newPage();
  await bpage.goto('/?board=1&nosw=1');
  await sleep(bpage, 5000);
  await ctx.close();
});

import { test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { hook } from './play';

/**
 * Records the raw footage for the demo video (opt-in: VIDEO=1 npx playwright test video).
 * One real-speed run on the live game page plus the ?board=1 page, both recorded at 1920×1080.
 * The network is switched off after the first load, so everything in the footage runs from the
 * service worker. Gameplay is by a scripted test bot (human-like timing), not a person.
 * Output: ../docs/demo/raw/{game,board}.webm + timeline.json; scripts/make-video.mjs edits it.
 */
test.skip(!process.env.VIDEO, 'set VIDEO=1 to record');

const OUT = '../docs/demo/raw';
const W = 1920, H = 1080;
const sleep = (page: Page, ms: number) => page.waitForTimeout(ms);

/** Simulated earlier players for the booth board (labelled as simulated in the video). */
async function seedBoard(page: Page) {
  await page.evaluate(() => {
    const d = new Date(); const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const roles = ['ENTRY FRAGGER', 'SNIPER', 'ANCHOR', 'FLEX', 'SNIPER', 'ANCHOR', 'ENTRY FRAGGER', 'ROOKIE'];
    const names = ['KAI', 'MRZ', 'JNX', 'OLI', 'R3D', 'SKY', 'VEX', 'NOA'];
    const overall = [86, 79, 74, 68, 61, 52, 41, 23];
    localStorage.setItem('scouted.board.' + day, JSON.stringify(names.map((n, i) => {
      const o = overall[i];
      return { id: 's' + i, name: n, overall: o, reaction: Math.min(100, o + 4 - (i % 3) * 4), flick: o - 3 + (i % 3) * 3, track: Math.max(0, o - (i % 2) * 6), reactionMs: 188 + i * 18, flickMs: 470 + i * 45, flickAcc: 0.95 - i * 0.05, trackPct: 0.8 - i * 0.07, role: roles[i], tier: '', ts: Date.now() - (8 - i) * 240000, day };
    })));
  });
}

test('record demo footage', async ({ browser }) => {
  test.setTimeout(300_000);
  mkdirSync(OUT, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, acceptDownloads: true, recordVideo: { dir: OUT, size: { width: W, height: H } } });

  // Warm-up page (not used in the edit): installs the service worker while online.
  const warm = await ctx.newPage();
  await warm.goto('/?mute=1');
  await warm.evaluate(() => navigator.serviceWorker.ready);
  await seedBoard(warm);
  const warmVideo = warm.video();
  await warm.close();
  await warmVideo?.delete();
  await ctx.setOffline(true);

  const T: Record<string, number> = {};
  const g = await ctx.newPage(); const g0 = Date.now();
  const mark = (k: string) => { T[k] = (Date.now() - g0) / 1000; };
  await g.goto('/?mute=1&seed=42');
  await g.waitForFunction(() => (window as any).__scouted && document.body.classList.contains('ready'));
  mark('attract');

  const b = await ctx.newPage(); const b0 = Date.now();
  await b.goto('/?board=1');
  await b.waitForFunction(() => typeof (window as any).__board === 'function');
  T.boardOffset = (b0 - g0) / 1000;
  await g.bringToFront();

  let mx = W / 2, my = H / 2;
  const glide = async (x: number, y: number, ms: number) => {
    const steps = Math.max(4, Math.round(ms / 16)); const x0 = mx, y0 = my;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, e = 1 - Math.pow(1 - t, 3);
      mx = x0 + (x - x0) * e; my = y0 + (y - y0) * e;
      await g.mouse.move(mx, my); await sleep(g, ms / steps);
    }
  };
  const click = async () => { await g.mouse.down(); await g.mouse.up(); };
  // Human-like flick: a curved ballistic move that overshoots a little, then a short corrective sub-movement.
  const flickTo = async (x: number, y: number, ms: number) => {
    const x0 = mx, y0 = my, dx = x - x0, dy = y - y0, d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d, px = -uy, py = ux;
    const os = Math.min(38, d * (0.05 + Math.random() * 0.07));
    const ex = x + ux * os + px * (Math.random() - 0.5) * 14, ey = y + uy * os + py * (Math.random() - 0.5) * 14;
    const bend = (Math.random() < 0.5 ? -1 : 1) * d * (0.06 + Math.random() * 0.08);
    const cx = (x0 + ex) / 2 + px * bend, cy = (y0 + ey) / 2 + py * bend;
    const steps = Math.max(6, Math.round(ms * 0.78 / 12));
    for (let i = 1; i <= steps; i++) {
      const k = i / steps, t = k * k * k * (10 - 15 * k + 6 * k * k);
      mx = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * ex;
      my = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * ey;
      await g.mouse.move(mx, my); await sleep(g, ms * 0.78 / steps);
    }
    await glide(x, y, ms * 0.3);
  };

  // 1 — attract: idle cursor drifting
  await g.mouse.move(mx, my);
  for (let i = 0; i < 10; i++) await glide(W / 2 + Math.sin(i) * 240, H / 2 + Math.cos(i * 1.3) * 120, 900);
  await glide(W * 0.22, H * 0.56, 500);
  mark('click'); await click();

  // 3 — reaction, with one deliberate false start on trial 1
  await g.waitForFunction(() => (window as any).__scouted.stage() === 'reaction');
  mark('reaction');
  let early = false;
  while ((await hook(g, 'stage')) === 'reaction') {
    const p: any = await hook(g, 'probe');
    if (!early && p?.state === 'wait') { await sleep(g, 500); const q: any = await hook(g, 'probe'); if (q?.state === 'wait') { mark('early'); await click(); early = true; } }
    if (p?.state === 'signal') { await sleep(g, 175 + Math.random() * 70); await click(); }
    await sleep(g, 8);
  }

  // 4 — flick
  await g.waitForFunction(() => (window as any).__scouted.stage() === 'flick');
  mark('flick');
  let i = 0;
  while ((await hook(g, 'stage')) === 'flick') {
    const p: any = await hook(g, 'probe');
    if (p?.state === 'target') {
      await sleep(g, 90 + Math.random() * 60);
      const miss = i === 4;
      await flickTo(p.x + (miss ? p.r * 2.2 : (Math.random() - 0.5) * p.r * 0.9), p.y + (Math.random() - 0.5) * p.r * 0.9, 230 + Math.random() * 110);
      await click();
      if (miss) { await glide(p.x, p.y, 90); await click(); }
      i++;
    }
    await sleep(g, 8);
  }

  // 5 — tracking
  await g.waitForFunction(() => (window as any).__scouted.stage() === 'track');
  mark('track');
  let pressed = false; const t0 = Date.now();
  // Human-like tracking: aim at where the target was ~90 ms ago plus a guess of its motion, with hand noise,
  // so direction changes cost a moment of drift, as they do for people.
  const hist: { t: number; x: number; y: number }[] = [];
  let nx = 0, ny = 0;
  while ((await hook(g, 'stage')) === 'track') {
    const p: any = await hook(g, 'probe');
    if (p?.x !== undefined) {
      const now = Date.now(); hist.push({ t: now, x: p.x, y: p.y });
      while (hist.length > 2 && hist[1].t < now - 90) hist.shift();
      const h0 = hist[0], h1 = hist[hist.length - 1], dt = Math.max(1, h1.t - h0.t);
      const tx = h0.x + (h1.x - h0.x) / dt * 60, ty = h0.y + (h1.y - h0.y) / dt * 60;
      nx += -nx * 0.1 + (Math.random() - 0.5) * p.r * 0.18; ny += -ny * 0.1 + (Math.random() - 0.5) * p.r * 0.12;
      mx += (tx + nx - mx) * 0.5; my += (ty + ny - my) * 0.5;
      await g.mouse.move(mx, my);
      if (!pressed && Date.now() - t0 > 500) { await g.mouse.down(); pressed = true; }
    }
    await sleep(g, 10);
  }
  if (pressed) await g.mouse.up();

  // 6 — card, initials, PNG
  await g.waitForFunction(() => (window as any).__scouted.phase() === 'results');
  mark('results');
  await sleep(g, 3800);
  const letters = g.locator('.letter');
  mark('initials');
  for (const [slot, n] of [[0, 1], [1, 3], [2, 5]] as const) { // n clicks from blank → n-th letter: "ACE"
    const box = await letters.nth(slot).boundingBox();
    await glide(box!.x + box!.width / 2, box!.y + box!.height / 2, 260);
    for (let k = 0; k < n; k++) { await click(); await sleep(g, 40); }
  }
  mark('signed');
  await sleep(g, 5000); // let the booth screen show the new name before saving
  const save = g.locator('[data-act=save]');
  const sb = await save.boundingBox();
  await glide(sb!.x + sb!.width / 2, sb!.y + sb!.height / 2, 400);
  const dl = g.waitForEvent('download');
  mark('save'); await click();
  await (await dl).saveAs(`${OUT}/card.png`);
  await sleep(g, 7500);

  // 8 — next player → attract
  const next = g.locator('[data-act=next]');
  const nb = await next.boundingBox();
  await glide(nb!.x + nb!.width / 2, nb!.y + nb!.height / 2, 400);
  mark('next'); await click();
  await sleep(g, 6000);
  mark('end');

  T.report = (await hook<any>(g, 'report'))?.overall ?? -1;
  writeFileSync(`${OUT}/timeline.json`, JSON.stringify(T, null, 2));
  const gv = g.video(), bv = b.video();
  await g.close(); await b.close();
  await gv?.saveAs(`${OUT}/game.webm`); await bv?.saveAs(`${OUT}/board.webm`);
  await gv?.delete(); await bv?.delete();
  await ctx.close();
});

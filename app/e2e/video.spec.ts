import { simulatedEntries } from './sim-board';
import { PROFILES, bot } from './bot';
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

async function seedBoard(page: Page) {
  const d = new Date(); const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const entries = simulatedEntries(day);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), ['scouted.board.' + day, JSON.stringify(entries)]);
}

test('record demo footage', async ({ browser }) => {
  test.setTimeout(300_000);
  mkdirSync(OUT, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, screen: { width: W, height: H }, acceptDownloads: true, recordVideo: { dir: OUT, size: { width: W, height: H } } });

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
  const rclicks: number[] = [];
  await g.goto('/?mute=1&seed=42&qr=live');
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

  // 1 — attract: idle cursor drifting
  await g.mouse.move(mx, my);
  for (let i = 0; i < 10; i++) await glide(W / 2 + Math.sin(i) * 240, H / 2 + Math.cos(i * 1.3) * 120, 900);
  await glide(W * 0.22, H * 0.56, 500);
  mark('click'); await click();

  // 3–5 — the three drills, played by the in-page "good" bot (curved flicks, human reaction spread, lagged tracking).
  // It runs on the page's own frames, so test-runner latency can't make it play worse or better than its profile.
  await g.waitForFunction(() => (window as any).__scouted.phase() !== 'attract');
  const good = PROFILES.find((x) => x.name === 'good')!;
  await g.evaluate(bot, { p: good, seed: 7, earlyOnce: true, x0: mx, y0: my });
  const bm: any = await g.evaluate(() => (window as any).__botMarks);
  const rel = (t: number) => (t - g0) / 1000;
  T.reaction = rel(bm.reaction); T.flick = rel(bm.flick); T.track = rel(bm.track); if (bm.early) T.early = rel(bm.early);
  rclicks.push(...bm.rclicks.map(rel));
  mx = W / 2; my = H / 2;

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
  await sleep(g, 3000); // let the booth screen show the new name before saving
  const save = g.locator('[data-act=save]');
  const sb = await save.boundingBox();
  await glide(sb!.x + sb!.width / 2, sb!.y + sb!.height / 2, 400);
  const dl = g.waitForEvent('download');
  mark('save'); await click();
  await (await dl).saveAs(`${OUT}/card.png`);
  await sleep(g, 6500);
  const cardLink: string = await hook(g, 'cardLink');

  // 8 — next player → attract
  const next = g.locator('[data-act=next]');
  const nb = await next.boundingBox();
  await glide(nb!.x + nb!.width / 2, nb!.y + nb!.height / 2, 400);
  mark('next'); await click();
  await sleep(g, 6000);
  mark('end');

  T.report = (await hook<any>(g, 'report'))?.overall ?? -1;
  (T as any).rclicks = rclicks;
  writeFileSync(`${OUT}/timeline.json`, JSON.stringify(T, null, 2));
  const gv = g.video(), bv = b.video();
  await g.close(); await b.close();
  await gv?.saveAs(`${OUT}/game.webm`); await bv?.saveAs(`${OUT}/board.webm`);
  await gv?.delete(); await bv?.delete();
  await ctx.close();

  // Phone shot: the link inside the card's QR code, opened on a phone-sized screen (same build, local copy).
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, recordVideo: { dir: OUT, size: { width: 390, height: 844 } } });
  const ph = await phone.newPage();
  await ph.goto('/?mute=1' + cardLink.slice(cardLink.indexOf('#')));
  await sleep(ph, 1500); await ph.mouse.wheel(0, 300); await sleep(ph, 2500); await ph.mouse.wheel(0, -300); await sleep(ph, 2000);
  const pv = ph.video(); await ph.close();
  await pv?.saveAs(`${OUT}/phone.webm`); await pv?.delete();
  await phone.close();
});

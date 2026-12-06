import { simulatedEntries } from './sim-board';
import { PROFILES, bot } from './bot';
import { test, type CDPSession, type Page } from '@playwright/test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { hook } from './play';

/**
 * Records the raw footage for the demo video (opt-in: VIDEO=1 npx playwright test video).
 * One run of the live game page plus the ?board=1 page at 1920×1080. The network is switched off
 * after the first load, so everything in the footage runs from the service worker. Gameplay is by a
 * scripted test bot (human-like timing), not a person.
 *
 * Stepped clock: the pages' clocks are frozen and advanced exactly 1/60 s per captured frame
 * (Playwright's fake clock for Date, performance.now and timers; a manual requestAnimationFrame;
 * CSS animations set from the same clock). The game's Web Audio runs in an OfflineAudioContext
 * rendered up to each frame's time, so every sound lands on the frame that triggered it. Capture
 * load can slow the recording down but can't drop frames or shift the sound.
 *
 * Output (docs/demo/raw/): game frames in $FRAMES_DIR (default raw/frames, frame k = k/60 s),
 * board-frames/ (every 2nd frame, half size, while the board is in the edit), theme-frames/ (3 s of the start
 * screen re-skinned with ?theme=demo), game-audio.s16
 * (interleaved stereo 16-bit), phone.webm, card.png, timeline.json (all times on the frame clock);
 * scripts/make-video.mjs edits it.
 */
test.skip(!process.env.VIDEO, 'set VIDEO=1 to record');
// Full Chromium's new headless mode on the Metal GPU: the default headless shell renders the canvas in software.
test.use({ channel: 'chromium', launchOptions: { args: ['--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] } });

const OUT = '../docs/demo/raw';
const FRAMES = process.env.FRAMES_DIR || `${OUT}/frames`;
const W = 1920, H = 1080, FPS = 60;

async function seedBoard(page: Page) {
  const d = new Date(); const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const entries = simulatedEntries(day);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), ['scouted.board.' + day, JSON.stringify(entries)]);
}

/** Runs in each page before its scripts. */
function stepper() {
  const w = window as any;
  // requestAnimationFrame only fires when the recorder steps a frame.
  const q: FrameRequestCallback[] = [];
  w.requestAnimationFrame = (cb: FrameRequestCallback) => { q.push(cb); return q.length; };
  w.cancelAnimationFrame = () => {};
  // Input timestamps on the same (fake) clock as performance.now.
  Object.defineProperty(Event.prototype, 'timeStamp', { get() { return performance.now(); } });
  // Web Audio → an OfflineAudioContext rendered in step with the frames.
  const SR = 48000, LEN = 240;
  let oac: OfflineAudioContext | null = null, base = 0, rendered: Promise<AudioBuffer> | null = null;
  const resume = OfflineAudioContext.prototype.resume;
  const quantum = 128 / SR;
  const audioTo = async (sec: number) => {
    if (!oac) return;
    const t = Math.ceil(sec / quantum) * quantum;
    if (t <= oac.currentTime + 1e-6 || t >= LEN - 1) return;
    const s = oac.suspend(t);
    // Rejects if rendering hasn't reached the previous suspend yet; it then runs on to t by itself.
    await resume.call(oac).catch(() => {});
    await s;
  };
  function FakeAudioContext() {
    oac = new OfflineAudioContext(2, SR * LEN, SR);
    base = performance.now();
    (oac as any).resume = () => Promise.resolve();
    (oac as any).close = () => Promise.resolve();
    void oac.suspend(quantum);
    rendered = oac.startRendering();
    return oac;
  }
  w.AudioContext = FakeAudioContext; w.webkitAudioContext = FakeAudioContext;
  // CSS animations follow the same clock.
  const started = new WeakMap<Animation, number>();
  w.__step = async () => {
    const now = performance.now();
    if (oac) await audioTo((now - base) / 1000);
    for (const cb of q.splice(0)) cb(now);
    for (const a of document.getAnimations()) {
      if (!started.has(a)) { started.set(a, now); a.pause(); }
      a.currentTime = now - started.get(a)!;
    }
    return { now, date: Date.now(), phase: w.__scouted ? w.__scouted.phase() : null };
  };
  w.__audioDump = async () => {
    if (!oac || !rendered) return null;
    const upTo = oac.currentTime;
    await resume.call(oac);
    const buf = await rendered;
    const n = Math.min(buf.length, Math.ceil(upTo * SR) + SR);
    const L = buf.getChannelData(0), R = buf.getChannelData(1), out = new Int16Array(n * 2);
    let peak = 0;
    for (let i = 0; i < n; i++) {
      const l = Math.max(-1, Math.min(1, L[i])), r = Math.max(-1, Math.min(1, R[i]));
      peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
      out[2 * i] = l * 32767; out[2 * i + 1] = r * 32767;
    }
    const u8 = new Uint8Array(out.buffer); let bin = '';
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
    return { b64: btoa(bin), base, sr: SR, peak };
  };
}

test('record demo footage', async ({ browser }) => {
  test.setTimeout(3_600_000);
  mkdirSync(OUT, { recursive: true });
  for (const d of [FRAMES, `${OUT}/board-frames`]) { rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); }
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, screen: { width: W, height: H }, acceptDownloads: true });

  // Warm-up page (not filmed, real clock): installs the service worker while online, seeds the board.
  const warm = await ctx.newPage();
  await warm.goto('/?mute=1');
  await warm.evaluate(() => navigator.serviceWorker.ready);
  await seedBoard(warm);
  await warm.close();
  await ctx.setOffline(true);

  await ctx.clock.install({ time: Date.now() });
  await ctx.addInitScript(stepper);
  const g = await ctx.newPage();
  await g.goto('/?seed=42&qr=live');
  await g.waitForFunction(() => (window as any).__scouted && document.body.classList.contains('ready'));
  const b = await ctx.newPage();
  await b.goto('/?board=1');
  await b.waitForFunction(() => typeof (window as any).__board === 'function');
  await ctx.clock.pauseAt(await g.evaluate(() => Date.now() + 200));

  const gc: CDPSession = await ctx.newCDPSession(g), bc: CDPSession = await ctx.newCDPSession(b);
  let k = 0, D0 = 0, P0 = 0, phase: string | null = null, boardOn = false;
  const T: Record<string, any> = { fps: FPS, boardOffset: 0 };
  const now = () => Math.round(k * 1000 / FPS) / 1000;
  const mark = (key: string) => { T[key] = now(); };
  const shoot = async (c: CDPSession, file: string, scale = 1) => {
    const r = await c.send('Page.captureScreenshot', { format: 'jpeg', quality: 92, optimizeForSpeed: true, ...(scale !== 1 ? { clip: { x: 0, y: 0, width: W, height: H, scale } } : {}) });
    writeFileSync(file, Buffer.from(r.data, 'base64'));
  };
  /** Advance one frame on both pages and capture it. */
  const step = async () => {
    if (k > 0) await ctx.clock.runFor(Math.round(k * 1000 / FPS) - Math.round((k - 1) * 1000 / FPS));
    const s: any = await g.evaluate(() => (window as any).__step());
    await b.evaluate(() => (window as any).__step());
    if (k === 0) { D0 = s.date; P0 = s.now; }
    phase = s.phase;
    await shoot(gc, `${FRAMES}/${String(k).padStart(6, '0')}.jpg`);
    if (boardOn && k % 2 === 0) await shoot(bc, `${OUT}/board-frames/${String(k).padStart(6, '0')}.jpg`, 0.5);
    k++;
    if (k % 600 === 0) console.log(`frame ${k} (${now().toFixed(1)} s) ${phase}`);
  };
  const wait = async (ms: number) => { const end = k + Math.round(ms * FPS / 1000); while (k < end) await step(); };

  let mx = W / 2, my = H / 2;
  const glide = async (x: number, y: number, ms: number) => {
    const n = Math.max(1, Math.round(ms * FPS / 1000)), x0 = mx, y0 = my;
    for (let i = 1; i <= n; i++) {
      const e = 1 - Math.pow(1 - i / n, 3);
      mx = x0 + (x - x0) * e; my = y0 + (y - y0) * e;
      await g.mouse.move(mx, my); await step();
    }
  };
  const click = async () => { await g.mouse.down(); await step(); await g.mouse.up(); await step(); };

  // 1 — attract: idle cursor drifting
  await g.mouse.move(mx, my);
  await step(); mark('attract');
  for (let i = 0; i < 10; i++) await glide(W / 2 + Math.sin(i) * 240, H / 2 + Math.cos(i * 1.3) * 120, 900);
  await glide(W * 0.22, H * 0.56, 500);
  mark('click'); await click();

  // 3–5 — the three drills, played by the in-page bot on the page's own (stepped) frames.
  // "strong" bot, seed 17: a realistic 75–85 run with one drill that stands out (scouted at 1920×1080, game seed 42).
  while (phase === 'attract') await step();
  const p = PROFILES.find((x) => x.name === (process.env.BOT || 'strong'))!;
  const botRun = g.evaluate(bot, { p, seed: Number(process.env.BOT_SEED || 17), earlyOnce: true, x0: mx, y0: my });
  while (phase !== 'results') await step();
  mark('results');
  const rep: any = await botRun;
  T.report = rep.overall; T.role = rep.role; T.tier = rep.tier;
  const bm: any = await g.evaluate(() => (window as any).__botMarks);
  const rel = (t: number) => Math.round(t - D0) / 1000;
  T.reaction = rel(bm.reaction); T.flick = rel(bm.flick); T.track = rel(bm.track); if (bm.early) T.early = rel(bm.early);
  T.rclicks = bm.rclicks.map(rel);
  mx = W / 2; my = H / 2;

  // 6 — card, initials, PNG; the booth board is filmed from here on.
  boardOn = true;
  await wait(3800);
  const letters = g.locator('.letter');
  mark('initials');
  for (const [slot, n] of [[0, 1], [1, 3], [2, 5]] as const) { // n clicks from blank → n-th letter: "ACE"
    const box = await letters.nth(slot).boundingBox();
    await glide(box!.x + box!.width / 2, box!.y + box!.height / 2, 260);
    for (let i = 0; i < n; i++) { await click(); await wait(40); }
  }
  mark('signed');
  await wait(3000); // let the booth screen show the new name before saving
  const sb = await g.locator('[data-act=save]').boundingBox();
  await glide(sb!.x + sb!.width / 2, sb!.y + sb!.height / 2, 400);
  const dl = g.waitForEvent('download');
  mark('save'); await click();
  await (await dl).saveAs(`${OUT}/card.png`);
  await wait(6500);
  boardOn = false;
  const cardLink: string = await hook(g, 'cardLink');
  T.cardLink = cardLink;

  // 8 — next player → attract
  const nb = await g.locator('[data-act=next]').boundingBox();
  await glide(nb!.x + nb!.width / 2, nb!.y + nb!.height / 2, 400);
  mark('next'); await click();
  await wait(6000);
  mark('end');
  T.frames = k;

  // Re-skin insert: the same build with ?theme=demo (theme-demo.json), on the same booth's board. The theme file
  // is fetched from the network, so this page alone is loaded online.
  await ctx.setOffline(false);
  const th = await ctx.newPage();
  await th.goto('/?seed=42&theme=demo');
  await th.waitForFunction(() => document.body.classList.contains('ready') && getComputedStyle(document.documentElement).getPropertyValue('--ice').trim() === '#b48cff');
  const tc = await ctx.newCDPSession(th);
  rmSync(`${OUT}/theme-frames`, { recursive: true, force: true }); mkdirSync(`${OUT}/theme-frames`);
  for (let i = 0; i < 3 * FPS; i++) {
    if (i > 0) await ctx.clock.runFor(Math.round(i * 1000 / FPS) - Math.round((i - 1) * 1000 / FPS));
    await th.evaluate(() => (window as any).__step());
    await shoot(tc, `${OUT}/theme-frames/${String(i).padStart(6, '0')}.jpg`);
  }
  await th.close();

  const au: any = await g.evaluate(() => (window as any).__audioDump());
  if (au) {
    writeFileSync(`${OUT}/game-audio.s16`, Buffer.from(au.b64, 'base64'));
    T.audioStart = (au.base - P0) / 1000; T.audioRate = au.sr; T.audioPeak = au.peak;
  }
  writeFileSync(`${OUT}/timeline.json`, JSON.stringify(T, null, 2));
  await g.close(); await b.close();
  await ctx.close();

  // Phone shot (real clock): the link inside the card's QR code, opened on a phone-sized screen (same build, local copy).
  // No share sheet in a headless browser, so the button takes its clipboard path and shows LINK COPIED.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'], recordVideo: { dir: OUT, size: { width: 390, height: 844 } } });
  await phone.addInitScript(() => Object.defineProperty(Navigator.prototype, 'share', { value: undefined }));
  const t0 = Date.now();
  const ph = await phone.newPage();
  await ph.goto(new URL('/?mute=1' + cardLink.slice(cardLink.indexOf('#')), g.url()).href);
  await ph.waitForFunction(() => document.body.classList.contains('cardview'));
  T.phoneReady = (Date.now() - t0) / 1000;
  await ph.waitForTimeout(2600);
  await ph.getByRole('button', { name: /challenge a friend/i }).tap();
  T.phoneTap = (Date.now() - t0) / 1000;
  await ph.waitForTimeout(3500);
  writeFileSync(`${OUT}/timeline.json`, JSON.stringify(T, null, 2));
  const pv = ph.video(); await ph.close();
  await pv?.saveAs(`${OUT}/phone.webm`); await pv?.delete();
  await phone.close();
});

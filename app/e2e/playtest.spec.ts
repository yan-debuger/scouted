/**
 * Simulated playtest (opt-in: PLAYTEST=1). Real-time aim can't be played by an LLM agent, so these
 * bots model human players instead: Gaussian reaction times, Fitts'-law flicks with endpoint scatter
 * and corrections, and lagged, noisy tracking with partial prediction. The bot runs inside the page on requestAnimationFrame
 * and dispatches pointer events, so timing is not distorted by test-runner round trips.
 * Used to check the difficulty curve and tier spread, not as proof of how real people score.
 */
import { test } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';

type Profile = { name: string; rt: number; rtSd: number; a: number; b: number; noise: number; lag: number; trackNoise: number; decoyP: number; predict: number };
const PROFILES: Profile[] = [
  { name: 'casual', predict: 0.4, rt: 360, rtSd: 60, a: 230, b: 200, noise: 0.55, lag: 170, trackNoise: 0.6, decoyP: 0.3 },
  { name: 'average', predict: 0.65, rt: 270, rtSd: 40, a: 160, b: 140, noise: 0.4, lag: 120, trackNoise: 0.45, decoyP: 0.15 },
  { name: 'good', predict: 0.8, rt: 220, rtSd: 25, a: 110, b: 100, noise: 0.3, lag: 80, trackNoise: 0.35, decoyP: 0.06 },
  { name: 'elite', predict: 0.9, rt: 185, rtSd: 15, a: 80, b: 75, noise: 0.22, lag: 50, trackNoise: 0.25, decoyP: 0.02 }
];
const VIEWS = [{ w: 1600, h: 900 }, { w: 1280, h: 720 }, { w: 390, h: 450 }];
const SEEDS = [11, 29];
const rows: string[] = [];

test.skip(!process.env.PLAYTEST, 'opt-in: PLAYTEST=1');
test.describe.configure({ mode: 'parallel' });

for (const v of VIEWS) for (const p of PROFILES) for (const seed of SEEDS) {
  test(`${p.name} ${v.w}x${v.h} seed ${seed}`, async ({ browser }) => {
    test.setTimeout(150_000);
    const page = await browser.newPage({ viewport: { width: v.w, height: v.h } });
    await page.goto(`/?seed=${seed}&mute=1&nosw=1`);
    await page.waitForFunction(() => (window as any).__scouted && document.body.classList.contains('ready'));
    const rep = await page.evaluate(bot, { p, seed });
    const r = rep as any;
    const row = `| ${p.name} | ${v.w}×${v.h} | ${seed} | ${r.overall} | ${r.reaction} (${r.reactionMs} ms) | ${r.flick} (${r.flickMs} ms, ${Math.round(r.flickAcc * 100)} %) | ${r.track} (${Math.round(r.trackPct * 100)} %) | ${r.tier} | ${r.role} |`;
    rows.push(row);
    console.log(row);
    await page.close();
  });
}

test.afterAll(() => {
  if (!rows.length) return;
  mkdirSync('test-results', { recursive: true });
  writeFileSync(`test-results/playtest-${process.pid}.md`, rows.join('\n') + '\n');
});

/** Runs in the page. */
function bot({ p, seed }: { p: Profile; seed: number }): Promise<unknown> {
  const S = (window as any).__scouted;
  const cv = document.getElementById('stage') as HTMLCanvasElement;
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
  let mx = innerWidth / 2, my = innerHeight / 2, held = false;
  const ev = (type: string, buttons: number) => cv.dispatchEvent(new PointerEvent(type, { clientX: mx, clientY: my, buttons, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true, bubbles: true }));
  const moveTo = (x: number, y: number) => { mx = x; my = y; ev('pointerrawupdate', held ? 1 : 0); ev('pointermove', held ? 1 : 0); };
  const down = () => { held = true; ev('pointerdown', 1); };
  const up = () => { held = false; ev('pointerup', 0); };
  const click = () => { down(); up(); };

  type Plan = { t: number; fn: () => void };
  let plans: Plan[] = [];
  let move: { t0: number; dur: number; x0: number; y0: number; x1: number; y1: number; then: () => void } | null = null;
  const minJerk = (k: number) => k * k * k * (10 - 15 * k + 6 * k * k);
  const fitts = (d: number, w: number) => p.a + p.b * Math.log2(d / w + 1);

  let started = false, lastStage: string | null = null, seenSignal = -1, flickKey = '', corrections = 0;
  const hist: { t: number; x: number; y: number }[] = [];
  let ox = 0, oy = 0; // tracking noise (Ornstein-Uhlenbeck)

  return new Promise((resolve) => {
    const frame = (now: number) => {
      const phase = S.phase(), stage = S.stage();
      if (!started && phase === 'attract') { started = true; plans.push({ t: now + 800, fn: click }); }
      if (phase === 'results') { if (held) up(); resolve(S.report()); return; }
      if (stage !== lastStage) { plans = []; move = null; hist.length = 0; if (held && stage !== 'track') up(); lastStage = stage; }
      const pr = stage ? S.probe() : null;

      if (stage === 'reaction' && pr) {
        if ((pr.state === 'signal' || pr.state === 'decoy') && seenSignal < 0) {
          seenSignal = now;
          if (pr.state === 'signal' || rnd() < p.decoyP) plans.push({ t: now + Math.max(130, p.rt + gauss() * p.rtSd), fn: click });
        }
        if (pr.state !== 'signal' && pr.state !== 'decoy') seenSignal = -1;
      }

      if (stage === 'flick' && pr?.state === 'target') {
        const key = `${Math.round(pr.x)},${Math.round(pr.y)}`;
        if (key !== flickKey) {
          flickKey = key; corrections = 0; move = null; plans = [];
          const aim = (x0: number, y0: number, delay: number, sc: number) => {
            const ex = pr.x + gauss() * p.noise * sc * pr.r, ey = pr.y + gauss() * p.noise * sc * pr.r;
            const d = Math.hypot(ex - x0, ey - y0);
            plans.push({ t: now + delay, fn: () => {
              move = { t0: performance.now(), dur: fitts(d, 2 * pr.r), x0: mx, y0: my, x1: ex, y1: ey, then: () => {
                click();
                const cur = S.probe();
                if (cur?.state === 'target' && `${Math.round(cur.x)},${Math.round(cur.y)}` === flickKey && corrections < 2) {
                  corrections++;
                  const ex2 = cur.x + gauss() * p.noise * 0.6 * cur.r, ey2 = cur.y + gauss() * p.noise * 0.6 * cur.r;
                  move = { t0: performance.now() + 110, dur: fitts(Math.hypot(ex2 - mx, ey2 - my), 2 * cur.r) * 0.8, x0: mx, y0: my, x1: ex2, y1: ey2, then: click };
                }
              } };
            } });
          };
          aim(mx, my, Math.max(150, p.rt * 0.9 + gauss() * p.rtSd), 1);
        }
      }

      if (stage === 'track' && pr && pr.x !== undefined) {
        hist.push({ t: now, x: pr.x, y: pr.y });
        while (hist.length > 2 && hist[1].t < now - p.lag) hist.shift();
        if (!held && hist.length && now - hist[0].t >= 0) plans.length || plans.push({ t: now + 250 + p.rt, fn: down });
        // Humans don't just lag: they extrapolate the strafe from what they saw, and get caught by direction changes.
        const h0 = hist[0], h1 = hist[Math.min(hist.length - 1, 3)];
        const dtv = Math.max(1, h1.t - h0.t), vx = (h1.x - h0.x) / dtv, vy = (h1.y - h0.y) / dtv;
        const px = h0.x + vx * p.lag * p.predict, py = h0.y + vy * p.lag * p.predict;
        ox += (-ox * 0.08) + gauss() * p.trackNoise * pr.r * 0.12;
        oy += (-oy * 0.08) + gauss() * p.trackNoise * pr.r * 0.12;
        if (held || plans.length) moveTo(px + ox, py + oy);
      }

      if (move) {
        const k = Math.min(1, (now - move.t0) / move.dur);
        if (k >= 0) {
          const e = minJerk(k);
          moveTo(move.x0 + (move.x1 - move.x0) * e, move.y0 + (move.y1 - move.y0) * e);
          if (k >= 1) { const m = move; move = null; m.then(); }
        }
      } else if (stage !== 'track') {
        moveTo(mx + gauss() * 0.3, my + gauss() * 0.3); // a resting hand still jitters (also keeps the idle timer quiet)
      }

      const due = plans.filter((q) => q.t <= now);
      plans = plans.filter((q) => q.t > now);
      for (const q of due) q.fn();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

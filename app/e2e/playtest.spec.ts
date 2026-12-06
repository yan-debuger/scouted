/**
 * Simulated playtest (opt-in: PLAYTEST=1). Real-time aim can't be played by an LLM agent, so these
 * bots model human players instead: Gaussian reaction times, Fitts'-law flicks with endpoint scatter
 * and corrections, and lagged, noisy tracking with partial prediction. The bot runs inside the page on requestAnimationFrame
 * and dispatches pointer events, so timing is not distorted by test-runner round trips.
 * Used to check the difficulty curve and tier spread, not as proof of how real people score.
 */
import { test } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { PROFILES, bot } from './bot';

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


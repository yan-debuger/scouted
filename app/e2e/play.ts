import type { Page } from '@playwright/test';

type Probe = { state: string; x?: number; y?: number; r?: number } | null;
export const hook = <T>(page: Page, fn: string) => page.evaluate((f) => (window as any).__scouted[f](), fn) as Promise<T>;

export async function playReaction(page: Page) {
  while ((await hook<string | null>(page, 'stage')) === 'reaction') {
    const p = await hook<Probe>(page, 'probe');
    if (p?.state === 'signal') { await page.waitForTimeout(130); await page.mouse.click(800, 450); } // <100 ms counts as anticipation
    await page.waitForTimeout(16);
  }
}

export async function playFlick(page: Page) {
  while ((await hook<string | null>(page, 'stage')) === 'flick') {
    const p = await hook<Probe>(page, 'probe');
    if (p?.state === 'target' && p.x !== undefined && p.y !== undefined) {
      await page.mouse.move(p.x + 3, p.y + 2, { steps: 4 });
      await page.mouse.down(); await page.mouse.up();
    }
    await page.waitForTimeout(16);
  }
}

export async function playTrack(page: Page) {
  let pressed = false;
  while ((await hook<string | null>(page, 'stage')) === 'track') {
    const p = await hook<Probe>(page, 'probe');
    if (p?.x !== undefined && p.y !== undefined) {
      await page.mouse.move(p.x, p.y);
      if (!pressed) { await page.mouse.down(); pressed = true; }
    }
    await page.waitForTimeout(8);
  }
  if (pressed) await page.mouse.up();
}


/** Plays the three drills from the moment the run starts until the card screen. */
export async function playDrills(page: Page) {
  await page.waitForFunction(() => (window as any).__scouted.stage() === 'reaction');
  await playReaction(page);
  await page.waitForFunction(() => (window as any).__scouted.stage() === 'flick');
  await playFlick(page);
  await page.waitForFunction(() => (window as any).__scouted.stage() === 'track');
  await playTrack(page);
  await page.waitForFunction(() => (window as any).__scouted.phase() === 'results');
}

import { describe, expect, it } from 'vitest';
import { buildReport, flickScore, median, reactionScore, roleFor, tierFor, trackScore, PRO_BASELINE } from '../src/scoring';

describe('scoring curves', () => {
  it('reaction: elite is 100, slow is 0, penalties apply', () => {
    expect(reactionScore(160)).toBe(100);
    expect(reactionScore(400)).toBe(0);
    expect(reactionScore(280)).toBeCloseTo(50, 0);
    expect(reactionScore(160, 1, 1)).toBe(86);
    expect(reactionScore(0)).toBe(0);
  });
  it('flick: monotonic in speed and accuracy', () => {
    expect(flickScore(320, 1, 1)).toBe(100);
    expect(flickScore(400, 0.9, 0.5)).toBeGreaterThan(flickScore(600, 0.9, 0.5));
    expect(flickScore(500, 1, 0.5)).toBeGreaterThan(flickScore(500, 0.6, 0.5));
    expect(flickScore(0, 1, 1)).toBe(0);
  });
  it('track: clamps at both ends', () => {
    expect(trackScore(0)).toBe(0);
    expect(trackScore(1)).toBe(100);
    expect(trackScore(0.55)).toBeCloseTo(33, 5);
    expect(trackScore(0.85)).toBeCloseTo(68, 5);
    let prev = -1; // monotonic everywhere
    for (let p = 0; p <= 1.0001; p += 0.005) { const v = trackScore(p); expect(v).toBeGreaterThanOrEqual(prev); prev = v; }
  });
  it('median handles even/odd', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBe(0);
  });
});

describe('roles and tiers', () => {
  it('picks the strongest lane, FLEX when balanced and decent', () => {
    expect(roleFor(90, 60, 50)).toBe('ENTRY FRAGGER');
    expect(roleFor(50, 90, 60)).toBe('SNIPER');
    expect(roleFor(40, 50, 80)).toBe('ANCHOR');
    expect(roleFor(70, 75, 72)).toBe('FLEX');
    expect(roleFor(20, 25, 22)).not.toBe('FLEX');
  });
  it('projects no pro role for a very low overall', () => {
    expect(roleFor(0, 11, 0, 4)).toBe('ROOKIE');
    expect(roleFor(40, 50, 80, 30)).toBe('ANCHOR');
    const r = buildReport({ times: [668, 700, 650, 640, 690], falseStarts: 0, decoyHits: 0 }, { times: [1152], offsets: [0.5], misses: 2, timeouts: 1, total: 4 }, { onTarget: 280, total: 14000, held: 14000 });
    expect(r.role).toBe('ROOKIE');
    expect(r.trackHeld).toBe(1);
  });
  it('tiers are ordered', () => {
    expect(tierFor(95)).toBe('FRANCHISE TALENT');
    expect(tierFor(10)).toBe('WARMING UP');
  });
});

describe('buildReport', () => {
  it('produces a consistent report', () => {
    const r = buildReport(
      { times: [200, 220, 210, 260, 190], falseStarts: 0, decoyHits: 0 },
      { times: [450, 500, 480], offsets: [0.2, 0.4, 0.3], misses: 1, timeouts: 0, total: 4 },
      { onTarget: 9000, total: 12000, held: 11000 }
    );
    expect(r.reactionMs).toBe(210);
    expect(r.flickAcc).toBeCloseTo(0.75);
    expect(r.trackPct).toBeCloseTo(0.75);
    expect(r.overall).toBeGreaterThan(0);
    expect(r.overall).toBeLessThanOrEqual(100);
  });
  it('empty run scores zero without NaN', () => {
    const r = buildReport({ times: [], falseStarts: 3, decoyHits: 0 }, { times: [], offsets: [], misses: 0, timeouts: 12, total: 12 }, { onTarget: 0, total: 0, held: 0 });
    expect(r.overall).toBe(0);
    expect(Number.isNaN(r.flickPrecision)).toBe(false);
  });
  it('pro baseline is high but not perfect', () => {
    expect(PRO_BASELINE.reaction).toBeGreaterThan(85);
    expect(PRO_BASELINE.flick).toBeGreaterThan(80);
    expect(PRO_BASELINE.track).toBeGreaterThan(80);
  });
});

/**
 * Scoring model. Pure functions — unit tested in tests/scoring.test.ts.
 * Every curve and baseline lives here so methodology.md can cite one place.
 */
import { clamp } from './core/rng';

export interface ReactionResult { times: number[]; falseStarts: number; decoyHits: number }
export interface FlickResult { times: number[]; offsets: number[]; misses: number; timeouts: number; total: number }
export interface TrackResult { onTarget: number; total: number; held: number }

export type Role = 'ENTRY FRAGGER' | 'SNIPER' | 'ANCHOR' | 'FLEX' | 'ROOKIE';

export interface Report {
  reactionMs: number; // median, ms (0 = no valid trial)
  reactionBest: number;
  falseStarts: number;
  decoyHits: number;
  flickMs: number; // mean time-to-kill of hits, ms
  flickAcc: number; // hits / (hits + misses + timeouts)
  flickPrecision: number; // 1 = dead center, 0 = edge of target
  trackPct: number; // 0..1 share of the stage spent firing on target
  trackHeld: number; // 0..1 share of the stage the button was held (diagnostic, not scored)
  reaction: number; flick: number; track: number; // 0..100 sub-scores
  overall: number; // 0..100
  role: Role;
  roleLine: string;
  tier: string;
}

/** ILLUSTRATIVE pro baselines. Not measured from real players — labeled as such everywhere they appear. */
export const PRO_BASELINE = {
  reactionMs: 170,
  flickMs: 430,
  flickAcc: 0.9,
  trackPct: 0.92,
  reaction: 0, flick: 0, track: 0 // filled below
};

export const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** 160 ms (elite) → 100, 400 ms → 0. Each false start −6, each decoy hit −8. */
export function reactionScore(ms: number, falseStarts = 0, decoyHits = 0): number {
  if (ms <= 0) return 0;
  const base = clamp((400 - ms) / (400 - 160)) * 100;
  return clamp(base - falseStarts * 6 - decoyHits * 8, 0, 100);
}

/** Speed: 320 ms → 1, 950 ms → 0. Accuracy weighted 45 %, precision bonus up to +5. */
export function flickScore(ms: number, acc: number, precision: number): number {
  if (ms <= 0) return 0;
  const speed = clamp((950 - ms) / (950 - 320));
  return clamp((0.55 * speed + 0.45 * acc) * 100 + precision * 5 - 2.5, 0, 100);
}

/**
 * Piecewise-linear and monotonic: 15 % on target → 0, 55 % → 40, 85 % → 76, 100 % → 100.
 * Steeper at the top because on-target time bunches up among skilled players (simulated playtest, docs/playtest-sim.md):
 * a straight 15→85 % line gave every good player 100 and made almost every card an ANCHOR.
 */
export const TRACK_CURVE: readonly [number, number][] = [[0.15, 0], [0.55, 34], [0.85, 70], [1, 100]];
export function trackScore(pct: number): number {
  const c = TRACK_CURVE;
  if (pct <= c[0][0]) return 0;
  for (let i = 1; i < c.length; i++) {
    if (pct <= c[i][0]) return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * (pct - c[i - 1][0]) / (c[i][0] - c[i - 1][0]);
  }
  return 100;
}

export function tierFor(overall: number): string {
  if (overall >= 90) return 'FRANCHISE TALENT';
  if (overall >= 78) return 'PRO READY';
  if (overall >= 64) return 'ACADEMY PROSPECT';
  if (overall >= 48) return 'SEMI-PRO';
  if (overall >= 30) return 'RANKED GRINDER';
  return 'WARMING UP';
}

export const ROLE_LINES: Record<Role, string> = {
  'ENTRY FRAGGER': 'First through the door. Wins the first duel on pure reaction.',
  SNIPER: 'Long-range precision. Snaps to heads and lands the shot.',
  ANCHOR: 'Holds the line. Smooth crosshair, never lets a strafe escape.',
  FLEX: 'No weak lane. Slots into any role the comp needs.',
  ROOKIE: 'First reps on the board. Every pro started here. Run it back.'
};

/** Below this overall score no pro role is projected yet. */
export const ROOKIE_BELOW = 30;

export function roleFor(reaction: number, flick: number, track: number, overall = 100): Role {
  if (overall < ROOKIE_BELOW) return 'ROOKIE';
  const vals = [reaction, flick, track];
  const hi = Math.max(...vals), lo = Math.min(...vals);
  if (hi - lo <= 10 && hi >= 50) return 'FLEX';
  if (hi === reaction) return 'ENTRY FRAGGER';
  if (hi === flick) return 'SNIPER';
  return 'ANCHOR';
}

export const WEIGHTS = { reaction: 0.3, flick: 0.4, track: 0.3 };

/** One drill's 0–100 sub-score from its raw result: the same numbers buildReport puts on the card. */
export function drillScore(id: 'reaction' | 'flick' | 'track', res: ReactionResult | FlickResult | TrackResult): number {
  if (id === 'reaction') { const r = res as ReactionResult; return Math.round(reactionScore(Math.round(median(r.times)), r.falseStarts, r.decoyHits)); }
  if (id === 'flick') {
    const f = res as FlickResult;
    const hits = f.times.length, attempts = hits + f.misses + f.timeouts;
    return Math.round(flickScore(Math.round(mean(f.times)), attempts ? hits / attempts : 0, hits ? clamp(1 - mean(f.offsets)) : 0));
  }
  const t = res as TrackResult;
  return Math.round(trackScore(t.total > 0 ? clamp(t.onTarget / t.total) : 0));
}

/** The line under DRILL COMPLETE: today's best for this drill, or that you just set it. */
export function paceLine(score: number, todayBest: number[]): string {
  if (!todayBest.length) return "YOU SET TODAY'S PACE";
  const best = Math.max(...todayBest);
  return score > best ? 'NEW #1 TODAY' : `TODAY'S BEST ${best}`;
}

/** ?vs=ABC-82 from a friend's challenge link: up to 3 letters/digits and a 0–100 score, or null. */
export function parseChallenge(v: string | null): { name: string; score: number } | null {
  const m = /^([A-Z0-9]{0,3})-(\d{1,3})$/.exec(v ?? '');
  if (!m || Number(m[2]) > 100) return null;
  return { name: m[1], score: Number(m[2]) };
}

export function buildReport(r: ReactionResult, f: FlickResult, t: TrackResult): Report {
  const reactionMs = Math.round(median(r.times));
  const reactionBest = r.times.length ? Math.round(Math.min(...r.times)) : 0;
  const hits = f.times.length;
  const attempts = hits + f.misses + f.timeouts;
  const flickAcc = attempts ? hits / attempts : 0;
  const flickMs = Math.round(mean(f.times));
  const flickPrecision = hits ? clamp(1 - mean(f.offsets)) : 0;
  const trackPct = t.total > 0 ? clamp(t.onTarget / t.total) : 0;

  const reaction = Math.round(reactionScore(reactionMs, r.falseStarts, r.decoyHits));
  const flick = Math.round(flickScore(flickMs, flickAcc, flickPrecision));
  const track = Math.round(trackScore(trackPct));
  const overall = Math.round(reaction * WEIGHTS.reaction + flick * WEIGHTS.flick + track * WEIGHTS.track);
  const role = roleFor(reaction, flick, track, overall);
  const trackHeld = t.total > 0 ? clamp(t.held / t.total) : 0;
  return {
    reactionMs, reactionBest, falseStarts: r.falseStarts, decoyHits: r.decoyHits,
    flickMs, flickAcc, flickPrecision, trackPct, trackHeld,
    reaction, flick, track, overall,
    role, roleLine: ROLE_LINES[role], tier: tierFor(overall)
  };
}

PRO_BASELINE.reaction = Math.round(reactionScore(PRO_BASELINE.reactionMs));
PRO_BASELINE.flick = Math.round(flickScore(PRO_BASELINE.flickMs, PRO_BASELINE.flickAcc, 0.7));
PRO_BASELINE.track = Math.round(trackScore(PRO_BASELINE.trackPct));

import { buildReport } from '../src/scoring';

/**
 * Simulated earlier players for the booth board (labelled as simulated in the video).
 * Each one is a synthetic run with human-like spread (log-normal reaction, flick speed tied to accuracy,
 * tracking spread by skill) pushed through the real scoring code, so roles and tiers fall out naturally
 * instead of following a pattern.
 */
export function simulatedEntries(day: string) {
  let s = 20261206;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
  const names = ['KAI', 'MRZ', 'JNX', 'OLI', 'R3D', 'SKY', 'VEX', 'NOA', 'TUX', 'DEE', 'ZAP', 'LUM'];
  return names.map((name, i) => {
    const skill = Math.min(1, Math.max(0, 0.18 + rnd() * 0.72 + gauss() * 0.06)); // 0 casual … 1 elite
    const rt = Math.exp(Math.log(330 - 140 * skill) + gauss() * 0.08);
    const reaction = { times: Array.from({ length: 5 }, () => rt * Math.exp(gauss() * 0.1)), falseStarts: rnd() < 0.3 - skill * 0.2 ? 1 : 0, decoyHits: rnd() < 0.25 - skill * 0.15 ? 1 : 0 };
    const hits = Math.round(14 * Math.min(1, 0.5 + skill * 0.45 + gauss() * 0.06));
    const fms = 720 - 330 * skill + gauss() * 45;
    const flick = { times: Array.from({ length: hits }, () => fms * Math.exp(gauss() * 0.12)), offsets: Array.from({ length: hits }, () => Math.min(1, Math.abs(0.55 - skill * 0.3 + gauss() * 0.15))), misses: Math.round(rnd() * 3 * (1 - skill)), timeouts: 14 - hits, total: 14 };
    const pct = Math.min(0.97, Math.max(0.08, 0.2 + skill * 0.62 + gauss() * 0.07));
    const track = { onTarget: pct * 12000, total: 12000, held: 11800 };
    const r = buildReport(reaction, flick, track);
    return { id: 's' + i, name, overall: r.overall, reaction: r.reaction, flick: r.flick, track: r.track, reactionMs: r.reactionMs, flickMs: r.flickMs, flickAcc: r.flickAcc, trackPct: r.trackPct, role: r.role, tier: r.tier, ts: Date.now() - (12 - i) * 210000, day };
  }).sort((a, b) => b.overall - a.overall);
}

export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

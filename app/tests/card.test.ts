import { describe, expect, it } from 'vitest';
import { decodeCard, encodeCard, scoutNote } from '../src/card';
import { buildReport } from '../src/scoring';

const r = buildReport(
  { times: [190, 210, 230, 205, 260], falseStarts: 1, decoyHits: 0 },
  { times: [420, 510, 600], offsets: [0.1, 0.5, 0.3], misses: 2, timeouts: 1, total: 6 },
  { onTarget: 8000, total: 14000, held: 13000 }
);

describe('card QR payload', () => {
  it('round-trips through the URL-safe encoding', () => {
    const m = { name: 'JB9', rank: 3, players: 41, date: '2026-12-06', serial: 40, flags: ['W', 'TP'] };
    const s = encodeCard(r, m);
    expect(s).toMatch(/^[A-Za-z0-9_-]+$/);
    const back = decodeCard(s)!;
    expect(back.m).toEqual(m);
    expect(back.r.overall).toBe(r.overall);
    expect(back.r.role).toBe(r.role);
    expect(back.r.flickAcc).toBeCloseTo(r.flickAcc, 2);
  });
  it('survives non-ASCII text and rejects garbage', () => {
    const s = encodeCard(r, { name: 'ÄB✓', rank: 0, players: 0, date: '2026-01-02', serial: 0 });
    expect(decodeCard(s)!.m.name).toBe('ÄB✓');
    expect(decodeCard(s)!.r.roleLine.length).toBeGreaterThan(10);
    expect(decodeCard('%%%not-base64')).toBeNull();
  });
  it('scout note names a strength', () => {
    expect(scoutNote(r)).toMatch(/reaction|flicks|strafing/i);
  });
});

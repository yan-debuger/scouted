import { describe, expect, it } from 'vitest';
import { decodeCard, encodeCard } from '../src/card';
import { C, EVENT, applyTheme } from '../src/core/theme';
import { lateRamp } from '../src/stages/track';
import { cardBase } from '../src/ui/results';
import { buildReport } from '../src/scoring';

const r = buildReport(
  { times: [200, 220, 240, 210, 230], falseStarts: 0, decoyHits: 0 },
  { times: [450, 520], offsets: [0.2, 0.4], misses: 1, timeouts: 0, total: 3 },
  { onTarget: 9000, total: 14000, held: 14000 }
);

describe('theme.json', () => {
  it('applies valid fields and ignores bad ones', () => {
    const ice = C.ice, volt = C.volt;
    expect(applyTheme({ primary: 'red', accent: '#12', eventName: 42 })).toEqual([]);
    expect(C.ice).toBe(ice); expect(C.volt).toBe(volt); expect(EVENT.name).toBe('');
    expect(applyTheme({ primary: '#00AAFF', accent: '#ff00aa', eventName: ' Spring LAN 2027 ', presentedBy: 'Campus Esports Club' }))
      .toEqual(['primary', 'accent', 'eventName', 'presentedBy']);
    expect(C.ice).toBe('#00AAFF'); expect(C.volt).toBe('#ff00aa');
    expect(EVENT).toEqual({ name: 'SPRING LAN 2027', presentedBy: 'Campus Esports Club' });
    expect(C.signal).toBe('#5fd4ff'); // the reaction signal stays blue: the instruction says "blue"
    expect(applyTheme({ presentedBy: 'x'.repeat(200) })).toEqual(['presentedBy']);
    expect(EVENT.presentedBy.length).toBe(40);
    Object.assign(C, { ice, volt }); Object.assign(EVENT, { name: '', presentedBy: '' });
  });
  it('survives a missing or broken file', () => {
    expect(applyTheme(null)).toEqual([]);
    expect(applyTheme('nope' as never)).toEqual([]);
  });
});

describe('W / TP marks', () => {
  it('ride along in the QR payload; old links decode with no marks', () => {
    const m = { name: 'ABC', rank: 1, players: 2, date: '2026-12-06', serial: 2 };
    expect(decodeCard(encodeCard(r, { ...m, flags: ['W', 'TP'] }))!.m.flags).toEqual(['W', 'TP']);
    expect(decodeCard(encodeCard(r, m))!.m.flags).toEqual([]);
    // a hand-edited link can't inject unknown marks
    const bad = btoa(JSON.stringify(['ABC', 50, 50, 50, 50, 200, 190, 0, 0, 500, 80, 70, 60, 0, 1, 2, '20261206', 2, 'W HACK'])).replace(/=+$/, '');
    expect(decodeCard(bad)!.m.flags).toEqual(['W']);
  });
});

describe('QR link target', () => {
  const at = (href: string) => { const u = new URL(href); return { protocol: u.protocol, hostname: u.hostname, origin: u.origin, pathname: u.pathname }; };
  const LIVE = 'https://yan-debuger.github.io/scouted/';
  it('points a local or offline booth build at the deployed build', () => {
    expect(cardBase(at('http://localhost:4173/'))).toBe(LIVE);
    expect(cardBase(at('http://127.0.0.1:5173/'))).toBe(LIVE);
    expect(cardBase(at('https://192.168.1.20/scouted/'))).toBe(LIVE);
    expect(cardBase(at('file:///Users/x/dist/index.html'))).toBe(LIVE);
  });
  it('keeps a public https host (a club hosting its own copy)', () => {
    expect(cardBase(at('https://club.example.org/scouted/'))).toBe('https://club.example.org/scouted/');
    expect(cardBase(at('https://club.example.org/scouted/'), true)).toBe(LIVE);
  });
});

describe('tracking difficulty', () => {
  it('ramps only in the last third, monotonically', () => {
    expect(lateRamp(0)).toBe(0); expect(lateRamp(0.6)).toBe(0); expect(lateRamp(1)).toBe(1);
    let prev = -1;
    for (let k = 0; k <= 1.0001; k += 0.01) { const v = lateRamp(k); expect(v).toBeGreaterThanOrEqual(prev); prev = v; }
  });
});

import { drillScore, paceLine, parseChallenge } from '../src/scoring';

describe('pace marker', () => {
  it('drill scores match the card', () => {
    const rr = { times: [200, 220, 240, 210, 230], falseStarts: 1, decoyHits: 0 };
    const fr = { times: [450, 520], offsets: [0.2, 0.4], misses: 1, timeouts: 0, total: 3 };
    const tr = { onTarget: 9000, total: 14000, held: 14000 };
    const rep = buildReport(rr, fr, tr);
    expect([drillScore('reaction', rr), drillScore('flick', fr), drillScore('track', tr)]).toEqual([rep.reaction, rep.flick, rep.track]);
  });
  it('says who set the pace', () => {
    expect(paceLine(50, [])).toBe("YOU SET TODAY'S PACE");
    expect(paceLine(80, [70, 79])).toBe('NEW #1 TODAY');
    expect(paceLine(79, [70, 79])).toBe("TODAY'S BEST 79");
  });
});

describe('challenge link', () => {
  it('accepts initials and a 0–100 score only', () => {
    expect(parseChallenge('ABC-82')).toEqual({ name: 'ABC', score: 82 });
    expect(parseChallenge('-82')).toEqual({ name: '', score: 82 });
    for (const bad of [null, '', 'ABCD-82', 'abc-82', 'ABC-101', 'ABC-<b>', 'ABC82']) expect(parseChallenge(bad)).toBeNull();
  });
});

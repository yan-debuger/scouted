/**
 * The scout card: a printed "combine report" rendered to its own 1080×1350 canvas,
 * so the exact same pixels are shown on screen, exported as PNG, and shown on the phone via QR.
 */
import qrcode from 'qrcode-generator';
import { C, cropMarks, F, font, text } from './core/theme';
import { PRO_BASELINE, ROLE_LINES, tierFor, type Report } from './scoring';

export const CARD_W = 1080;
export const CARD_H = 1350;

export interface CardMeta { name: string; rank: number; players: number; date: string; serial: number; qrUrl?: string }

const MONO = F.mono;

function bar(g: CanvasRenderingContext2D, x: number, y: number, w: number, you: number, pro: number, reveal: number) {
  // track
  g.fillStyle = '#d8d2c4'; g.fillRect(x, y, w, 18);
  // ticks every 10
  g.fillStyle = '#b9b2a2';
  for (let i = 1; i < 10; i++) g.fillRect(x + (w * i) / 10, y, 1, 18);
  // you
  g.fillStyle = C.paperInk; g.fillRect(x, y, (w * you * reveal) / 100, 18);
  // pro marker
  const px = x + (w * pro) / 100;
  g.fillStyle = C.flare;
  g.beginPath(); g.moveTo(px, y - 4); g.lineTo(px - 8, y - 16); g.lineTo(px + 8, y - 16); g.closePath(); g.fill();
  g.fillRect(px - 1.5, y - 4, 3, 26);
}

function halftone(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.save();
  g.fillStyle = 'rgba(20,23,28,0.07)';
  for (let yy = 0; yy < h; yy += 12) {
    for (let xx = 0; xx < w; xx += 12) {
      const k = 1 - xx / w; // fade to the right
      const r = 2.6 * k;
      if (r < 0.3) continue;
      g.beginPath(); g.arc(x + xx + ((yy / 12) % 2) * 6, y + yy, r, 0, Math.PI * 2); g.fill();
    }
  }
  g.restore();
}

/** reveal: 0..1 animates bars + numbers counting up. */
export function drawCard(cv: HTMLCanvasElement, r: Report, m: CardMeta, reveal = 1) {
  cv.width = CARD_W; cv.height = CARD_H;
  const g = cv.getContext('2d')!;
  const W = CARD_W, H = CARD_H, P = 64;
  g.fillStyle = C.paper; g.fillRect(0, 0, W, H);
  halftone(g, 0, 150, 560, 380);

  // header band
  g.fillStyle = C.paperInk; g.fillRect(0, 0, W, 112);
  text(g, 'SCOUTED', P, 76, { size: 64, weight: 800, color: C.paper, track: 6 });
  text(g, 'COMBINE REPORT', W - P, 50, { size: 22, weight: 700, color: C.ice, align: 'right', track: 6 });
  text(g, `No.${String(m.serial).padStart(4, '0')} · ${m.date}`, W - P, 82, { size: 20, family: MONO, weight: 500, color: '#9aa6b5', align: 'right' });

  // identity
  const name = m.name || 'PLAYER';
  text(g, 'PROSPECT', P, 190, { size: 22, weight: 700, color: '#6f6a5f', track: 6 });
  text(g, name, P - 4, 320, { size: 150, weight: 800, color: C.paperInk, track: 8 });

  text(g, 'PROJECTED ROLE', P, 400, { size: 22, weight: 700, color: '#6f6a5f', track: 6 });
  text(g, r.role, P - 2, 470, { size: 76, weight: 800, color: C.paperInk, track: 2 });
  g.font = font(28, 500); g.fillStyle = '#3c3f45';
  wrap(g, r.roleLine, P, 515, 560, 34);

  // overall block
  const ox = 690, oy = 160;
  g.fillStyle = C.paperInk; g.fillRect(ox, oy, W - P - ox, 330);
  text(g, 'OVERALL', ox + 30, oy + 52, { size: 22, weight: 700, color: '#9aa6b5', track: 6 });
  const shown = Math.round(r.overall * reveal);
  text(g, String(shown), ox + (W - P - ox) / 2, oy + 238, { size: shown >= 100 ? 140 : 190, family: MONO, weight: 700, color: C.volt, align: 'center' });
  text(g, '/ 100', ox + (W - P - ox) / 2, oy + 296, { size: 24, family: MONO, weight: 500, color: '#9aa6b5', align: 'center' });

  // tier stamp
  if (reveal >= 1) {
    g.save();
    g.font = font(40, 800); (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '4px';
    const tw = g.measureText(r.tier).width;
    // keep the stamp on the paper: right-align it to the overall block when the tier name is long
    const sx = Math.min(ox + 20, W - P - tw - 14);
    g.translate(sx, oy + 370); g.rotate(-0.07);
    g.strokeStyle = C.flare; g.lineWidth = 5;
    g.strokeRect(-14, -44, tw + 28, 60);
    g.fillStyle = C.flare; g.fillText(r.tier, 0, 0);
    g.restore();
  }

  // stat rows
  const rows: { label: string; value: string; sub: string; you: number; pro: number; proV: string }[] = [
    { label: 'REACTION', value: r.reactionMs ? `${r.reactionMs} ms` : '—', sub: `median of 5 · best ${r.reactionBest || '—'} ms · ${r.falseStarts} early · ${r.decoyHits} decoy`, you: r.reaction, pro: PRO_BASELINE.reaction, proV: `${PRO_BASELINE.reactionMs} ms` },
    { label: 'FLICK', value: r.flickMs ? `${r.flickMs} ms` : '—', sub: `${Math.round(r.flickAcc * 100)}% accuracy · ${Math.round(r.flickPrecision * 100)}% center precision`, you: r.flick, pro: PRO_BASELINE.flick, proV: `${PRO_BASELINE.flickMs} ms · ${Math.round(PRO_BASELINE.flickAcc * 100)}%` },
    { label: 'TRACKING', value: `${Math.round(r.trackPct * 100)}%`, sub: 'time on target while firing a strafing target', you: r.track, pro: PRO_BASELINE.track, proV: `${Math.round(PRO_BASELINE.trackPct * 100)}%` }
  ];
  let y = 640;
  g.fillStyle = C.paperInk; g.fillRect(P, y - 50, W - 2 * P, 3);
  text(g, 'COMBINE RESULTS', P, y - 64, { size: 22, weight: 700, color: '#6f6a5f', track: 6 });
  text(g, '▲ PRO BASELINE*', W - P, y - 64, { size: 20, weight: 700, color: C.flare, align: 'right', track: 3 });
  for (const row of rows) {
    text(g, row.label, P, y + 10, { size: 40, weight: 800, color: C.paperInk, track: 3 });
    text(g, row.value, P + 290, y + 10, { size: 40, family: MONO, weight: 600, color: C.paperInk });
    text(g, String(Math.round(row.you * reveal)), W - P, y + 10, { size: 54, family: MONO, weight: 700, color: C.paperInk, align: 'right' });
    text(g, row.sub, P, y + 46, { size: 21, family: MONO, weight: 400, color: '#5b5a55' });
    bar(g, P, y + 76, W - 2 * P - 190, row.you, row.pro, reveal);
    text(g, row.proV, W - P, y + 92, { size: 18, family: MONO, weight: 500, color: C.flare, align: 'right' });
    y += 178;
  }

  // scout's note
  text(g, "SCOUT'S NOTE", P, y - 10, { size: 20, weight: 700, color: '#6f6a5f', track: 5 });
  text(g, scoutNote(r), P + 190, y - 10, { size: 28, weight: 600, color: C.paperInk });

  // footer
  const fy = H - 118;
  g.fillStyle = C.paperInk; g.fillRect(P, fy - 22, W - 2 * P - (m.qrUrl ? 170 : 0), 2);
  if (m.rank > 0) text(g, `#${m.rank}`, P, fy + 48, { size: 64, family: MONO, weight: 700, color: C.paperInk });
  text(g, m.rank > 0 ? `TODAY · OF ${m.players}` : 'PRACTICE RUN', m.rank > 0 ? P + 140 : P, fy + 22, { size: 22, weight: 700, color: '#6f6a5f', track: 4 });
  text(g, 'BOOTH COMBINE', m.rank > 0 ? P + 140 : P, fy + 50, { size: 22, weight: 700, color: '#6f6a5f', track: 4 });
  const noteX = m.qrUrl ? W - P - 172 : W - P;
  text(g, '*Pro baseline values are illustrative,', noteX, fy + 22, { size: 18, family: MONO, weight: 400, color: '#5b5a55', align: 'right' });
  text(g, 'not real player data.', noteX, fy + 46, { size: 18, family: MONO, weight: 400, color: '#5b5a55', align: 'right' });
  text(g, 'Inspired by competitive FPS · original art', noteX, fy + 70, { size: 18, family: MONO, weight: 400, color: '#8a8679', align: 'right' });
  if (m.qrUrl) drawQr(g, m.qrUrl, W - P - 150, fy - 40, 150);

  cropMarks(g, 18, 130, W - 36, H - 148, 22, '#8a8679');
}

/** One deterministic line built from the strongest and the weakest lane. */
export function scoutNote(r: Report): string {
  const lanes = [['reaction', r.reaction], ['flick', r.flick], ['track', r.track]] as const;
  const best = [...lanes].sort((a, b) => b[1] - a[1])[0][0];
  const worst = [...lanes].sort((a, b) => a[1] - b[1])[0][0];
  const strong = { reaction: 'Explosive first-shot reaction.', flick: 'Clean, decisive flicks.', track: 'Glued to strafing targets.' }[best];
  let work = { reaction: 'Next rep: shave the reaction window.', flick: 'Next rep: commit to the first flick.', track: 'Next rep: smoother crosshair on strafes.' }[worst];
  if (worst === 'reaction' && r.falseStarts + r.decoyHits > 0) work = 'Next rep: trust the signal, not the guess.';
  if (best === worst || r.overall >= 90) work = 'Ready for a tryout.';
  return `${strong} ${work}`;
}

function wrap(g: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, lh: number) {
  const words = s.split(' ');
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > maxW && line) { g.fillText(line, x, y); line = w; y += lh; } else line = t;
  }
  if (line) g.fillText(line, x, y);
}

function drawQr(g: CanvasRenderingContext2D, url: string, x: number, y: number, size: number) {
  const qr = qrcode(0, 'L');
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount();
  const cell = size / n;
  g.fillStyle = C.paper; g.fillRect(x - 6, y - 6, size + 12, size + 12);
  g.fillStyle = C.paperInk;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect(x + c * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
}

const ROLES: Report['role'][] = ['ENTRY FRAGGER', 'SNIPER', 'ANCHOR', 'FLEX', 'ROOKIE']; // append only: index is in old QR links

/** Compact payload for the QR link: the phone re-renders the card from it, no server needed. */
export function encodeCard(r: Report, m: CardMeta): string {
  // Kept short so the QR stays scannable off a screen: role line and tier are re-derived on the phone.
  const p = [m.name, r.overall, r.reaction, r.flick, r.track, r.reactionMs, r.reactionBest, r.falseStarts, r.decoyHits, r.flickMs, Math.round(r.flickAcc * 100), Math.round(r.flickPrecision * 100), Math.round(r.trackPct * 100), ROLES.indexOf(r.role), m.rank, m.players, m.date.replace(/-/g, ''), m.serial];
  const bytes = new TextEncoder().encode(JSON.stringify(p));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeCard(s: string): { r: Report; m: CardMeta } | null {
  try {
    const b = s.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b);
    const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))) as (string | number)[];
    const n = (i: number) => Number(p[i]) || 0;
    const r: Report = {
      overall: n(1), reaction: n(2), flick: n(3), track: n(4), reactionMs: n(5), reactionBest: n(6), falseStarts: n(7), decoyHits: n(8),
      flickMs: n(9), flickAcc: n(10) / 100, flickPrecision: n(11) / 100, trackPct: n(12) / 100, trackHeld: 0,
      role: ROLES[n(13)] ?? 'FLEX', roleLine: '', tier: tierFor(n(1))
    };
    r.roleLine = ROLE_LINES[r.role];
    const d = String(p[16]);
    return { r, m: { name: String(p[0]).slice(0, 3), rank: n(14), players: n(15), date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, serial: n(17) } };
  } catch { return null; }
}

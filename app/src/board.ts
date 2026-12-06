/**
 * ?board=1 — the second-monitor live leaderboard. Fully offline:
 * reads today's board from localStorage, updates instantly over BroadcastChannel,
 * re-checks every few seconds (also catches the midnight rollover to a fresh board).
 */
import { C, F, cropMarks, text } from './core/theme';
import { Leaderboard, dayKey, type BoardMsg, type Entry } from './leaderboard';

export function runBoard(cv: HTMLCanvasElement) {
  const g = cv.getContext('2d', { alpha: false })!;
  const lb = new Leaderboard();
  let list: Entry[] = lb.list();
  let day = dayKey();
  let highlight = '';
  let highlightT = 0;
  let live = 'attract';
  let w = 0, h = 0, dpr = 1;

  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  };
  addEventListener('resize', resize); resize();

  lb.onMsg = (m: BoardMsg) => {
    list = lb.list();
    if (m.type === 'entry') { highlight = m.entry.id; highlightT = performance.now(); }
    if (m.type === 'live') live = m.stage;
  };
  setInterval(() => { const d = dayKey(); if (d !== day) day = d; list = lb.list(day); }, 4000);
  addEventListener('keydown', (e) => {
    if (e.altKey && e.shiftKey && e.code === 'KeyF') { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.(); }
  });
  cv.addEventListener('dblclick', () => void document.documentElement.requestFullscreen?.());

  const hook = window as unknown as { __board?: () => { day: string; count: number; top: string[]; live: string } };
  hook.__board = () => ({ day, count: list.length, top: list.slice(0, 10).map((e) => `${e.name || '---'}:${e.overall}`), live });

  const frame = (now: number) => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const u = Math.max(0.5, Math.min(w / 1600, h / 900));
    g.fillStyle = C.ink; g.fillRect(0, 0, w, h);
    cropMarks(g, 20, 20, w - 40, h - 40, 20 * u);
    const x = 80 * u;
    text(g, 'SCOUTED', x, 120 * u, { size: 96 * u, weight: 800, color: C.chalk, track: 4 });
    text(g, `TODAY'S TOP PROSPECTS · ${day}`, x + 4 * u, 166 * u, { size: 26 * u, weight: 700, color: C.ice, track: 5 });
    const players = list.length;
    text(g, `${players} PLAYER${players === 1 ? '' : 'S'} SCOUTED`, w - x, 120 * u, { size: 34 * u, family: F.mono, weight: 700, color: C.chalk, align: 'right' });
    const liveTxt = live === 'attract' || live === 'results' ? 'BOOTH OPEN · NEXT PLAYER STEP UP' : `ON THE RANGE · ${live.toUpperCase()}`;
    text(g, liveTxt, w - x, 166 * u, { size: 22 * u, family: F.mono, weight: 600, color: live === 'attract' || live === 'results' ? C.dim : C.volt, align: 'right' });

    // headline stats
    if (list.length) {
      const fastest = list.filter((e) => e.reactionMs > 0).sort((a, b) => a.reactionMs - b.reactionMs)[0];
      const steady = [...list].sort((a, b) => b.trackPct - a.trackPct)[0];
      const stats = [
        ['FASTEST REACTION', fastest ? `${fastest.reactionMs} ms` : '—', fastest?.name || '---'],
        ['BEST TRACKING', `${Math.round(steady.trackPct * 100)}%`, steady.name || '---'],
        ['TOP SCORE', `${list[0].overall}`, list[0].name || '---']
      ];
      stats.forEach(([k, v, n], i) => {
        const sx = x + i * 470 * u, sy = h - 120 * u;
        text(g, k, sx, sy, { size: 20 * u, weight: 700, color: C.dim, track: 4 });
        text(g, v, sx, sy + 52 * u, { size: 48 * u, family: F.mono, weight: 700, color: C.chalk });
        text(g, n, sx + 260 * u, sy + 52 * u, { size: 36 * u, weight: 800, color: C.ice, track: 3 });
      });
    }

    // table
    const top = list.slice(0, 10);
    const ty = 250 * u, rowH = Math.min(58 * u, (h - 450 * u) / 10);
    const cols = [x, x + 110 * u, x + 280 * u, x + 660 * u, x + 900 * u, x + 1100 * u, w - x];
    ['#', 'NAME', 'ROLE', 'REACTION', 'FLICK', 'TRACK', 'OVR'].forEach((hd, i) =>
      text(g, hd, cols[i], ty - 18 * u, { size: 18 * u, weight: 700, color: C.dim, track: 4, align: i === 6 ? 'right' : 'left' }));
    if (!top.length) text(g, 'Board is empty — first prospect sets the bar.', x, ty + 60 * u, { size: 40 * u, weight: 600, color: C.chalk });
    top.forEach((e, i) => {
      const y = ty + i * rowH + rowH * 0.72;
      const hl = e.id === highlight && now - highlightT < 8000;
      if (hl) {
        g.globalAlpha = 0.5 + 0.5 * Math.sin((now - highlightT) / 120);
        g.fillStyle = C.ink3; g.fillRect(x - 20 * u, ty + i * rowH, w - 2 * x + 40 * u, rowH - 4 * u);
        g.globalAlpha = 1;
      } else if (i === 0) { // today's #1: a lit hero row with a volt edge
        g.fillStyle = 'rgba(232,255,74,0.10)'; g.fillRect(x - 20 * u, ty, w - 2 * x + 40 * u, rowH - 4 * u);
        g.fillStyle = C.volt; g.fillRect(x - 20 * u, ty, 6 * u, rowH - 4 * u);
        g.globalAlpha = 0.25 + 0.2 * Math.sin(now / 500); g.strokeStyle = C.volt; g.lineWidth = 2 * u;
        g.strokeRect(x - 20 * u, ty, w - 2 * x + 40 * u, rowH - 4 * u); g.globalAlpha = 1;
      } else if (i % 2 === 0) { g.fillStyle = C.ink2; g.fillRect(x - 20 * u, ty + i * rowH, w - 2 * x + 40 * u, rowH - 4 * u); }
      const c = i === 0 ? C.volt : C.chalk;
      const sz = rowH * (i === 0 ? 0.66 : 0.56);
      text(g, String(i + 1), cols[0], y, { size: sz, family: F.mono, weight: 700, color: i < 3 ? C.volt : C.dim });
      text(g, e.name || '---', cols[1], y, { size: sz * 1.05, weight: 800, color: c, track: 4 });
      text(g, e.role, cols[2], y, { size: sz * 0.8, weight: 700, color: C.chalk, track: 2 });
      text(g, e.reactionMs ? `${e.reactionMs}ms` : '—', cols[3], y, { size: sz * 0.8, family: F.mono, weight: 500, color: C.chalk });
      text(g, `${Math.round(e.flickAcc * 100)}% ${e.flickMs}ms`, cols[4], y, { size: sz * 0.8, family: F.mono, weight: 500, color: C.chalk });
      text(g, `${Math.round(e.trackPct * 100)}%`, cols[5], y, { size: sz * 0.8, family: F.mono, weight: 500, color: C.chalk });
      text(g, String(e.overall), cols[6], y, { size: sz * 1.1, family: F.mono, weight: 800, color: c, align: 'right' });
    });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

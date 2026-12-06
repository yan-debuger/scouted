#!/usr/bin/env node
/**
 * Edits the demo video from the footage recorded by app/e2e/video.spec.ts.
 *   1. VIDEO=1 npx playwright test video        (in app/)  → docs/demo/raw/
 *   2. node scripts/make-video.mjs                          → docs/demo/scouted-demo.mp4
 * Narration: a local open-source TTS model (Qwen3-TTS via mlx-audio, see scripts/tts.py; set
 * TTS_PYTHON to that venv's python), with macOS `say` only as a fallback (TTS=say). Captions and
 * the end card are rendered with the game's own fonts in headless Chromium; ffmpeg cuts, overlays
 * and mixes. Needs FFMPEG (path to ffmpeg with libx264) or ffmpeg on PATH.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'docs/demo/raw');
const WORK = join(ROOT, 'docs/demo/work');
const OUT = join(ROOT, 'docs/demo/scouted-demo.mp4');
const FF = process.env.FFMPEG || 'ffmpeg';
const TTS = process.env.TTS || 'qwen';
const TTS_PYTHON = process.env.TTS_PYTHON || 'python3';
mkdirSync(WORK, { recursive: true });

const T = JSON.parse(readFileSync(join(RAW, 'timeline.json'), 'utf8'));

// ---- Edit decision list (seconds in the source footage) ----
const A = { src: 'game', from: 6.0, to: T.next - 0.9 }; // attract → drills → card, signed, saved
const B = { src: 'board', from: T.results - 1.2 - T.boardOffset, to: T.signed + 2.4 - T.boardOffset }; // second screen updating live
const C = { src: 'game', from: T.next - 0.9, to: T.end }; // next player → attract
const END = 5.5;
const lenA = A.to - A.from, lenB = B.to - B.from, lenC = C.to - C.from;
const at = (srcT) => srcT - A.from; // source time in A → output time
const oB = lenA, oC = lenA + lenB, oEnd = lenA + lenB + lenC, total = oEnd + END;

// ---- Narration (script: docs/video-script.md) ----
const lines = [
  { id: 'n1', at: 0.6, text: 'Booth lines are boring. What if waiting in line told you something about yourself?' },
  { id: 'n2', before: at(T.reaction), text: 'SCOUTED is a sixty-second combine. One click to start. No tutorial. Mouse only.' },
  { id: 'n3', at: at(T.reaction) + 0.2, text: 'Drill one: pure reaction. Click the instant the screen turns blue. Jump the gun, and it counts against you.' },
  { id: 'n4', at: at(T.flick) + 0.2, text: 'Drill two: flicks. Targets flash in far away. Speed and precision both matter.' },
  { id: 'n5', at: at(T.track) + 0.2, text: 'Drill three: tracking. Stay on a strafing target, and keep firing.' },
  { id: 'n6', at: at(T.results) + 0.3, text: 'Then you get your scouting report: reaction, flick and tracking, against illustrative pro baselines, a projected role, and a card you can sign and save.' },
  { id: 'n7', at: oB + 0.3, text: "A second screen shows today's top prospects. It updates live, and this whole run was recorded with the network switched off." },
  { id: 'n8', at: oC + 0.4, text: 'It resets itself for the next player. Built with JetBrains WebStorm and Junie. SCOUTED.' }
];
const probe = (f) => { try { execFileSync(FF, ['-hide_banner', '-i', f], { stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return e.stderr.toString(); } return ''; };
if (TTS === 'qwen') {
  writeFileSync(join(WORK, 'lines.json'), JSON.stringify(lines.map(({ id, text }) => ({ id, text }))));
  execFileSync(TTS_PYTHON, [join(ROOT, 'scripts/tts.py'), join(WORK, 'lines.json'), WORK], { stdio: ['ignore', 'ignore', 'inherit'] });
  const rep = JSON.parse(readFileSync(join(WORK, 'tts-report.json'), 'utf8'));
  const bad = rep.filter((r) => r.match < 0.9);
  if (bad.length) throw new Error(`TTS check failed: ${bad.map((r) => `${r.id} (${r.match}) heard "${r.heard}"`).join('; ')}`);
}
for (const l of lines) {
  const src = TTS === 'qwen' ? join(WORK, `${l.id}.wav`) : join(WORK, `${l.id}.aiff`), wav = join(WORK, `${l.id}-48k.wav`);
  if (TTS !== 'qwen') execFileSync('say', ['-v', process.env.VOICE || 'Samantha', '-o', src, l.text]);
  // trim leading/trailing silence, 48 kHz stereo, broadcast-ish loudness
  execFileSync(FF, ['-v', 'error', '-y', '-i', src, '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000', '-ac', '2', wav]);
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(probe(wav));
  l.len = m ? +m[2] * 60 + +m[3] : 0;
  l.file = wav;
}
let prevEnd = 0;
for (const l of lines) {
  if (l.before !== undefined) l.at = Math.max(prevEnd + 0.4, l.before - l.len - 0.3);
  if (l.at < prevEnd + 0.25) { console.warn(`! ${l.id} pushed from ${l.at.toFixed(2)} to ${(prevEnd + 0.25).toFixed(2)}`); l.at = prevEnd + 0.25; }
  prevEnd = l.at + l.len;
  console.log(`${l.id} ${l.at.toFixed(2)}–${prevEnd.toFixed(2)}s`);
}
if (prevEnd > total) throw new Error(`narration runs past the end (${prevEnd.toFixed(1)} > ${total.toFixed(1)})`);

// ---- Captions and end card, rendered with the game's fonts ----
const appRequire = createRequire(join(ROOT, 'app/package.json'));
const { chromium } = appRequire('@playwright/test');
const font = (pkg, w) => `file://${join(ROOT, 'app/node_modules/@fontsource', pkg, 'files', `${pkg}-latin-${w}-normal.woff2`)}`;
const css = `
@font-face{font-family:B;font-weight:600;src:url(${font('barlow-condensed', 600)})}
@font-face{font-family:B;font-weight:800;src:url(${font('barlow-condensed', 800)})}
@font-face{font-family:M;font-weight:500;src:url(${font('jetbrains-mono', 500)})}
@font-face{font-family:M;font-weight:700;src:url(${font('jetbrains-mono', 700)})}
html,body{margin:0;width:1920px;height:1080px;background:transparent;overflow:hidden}
.cap{position:absolute;display:flex;flex-direction:column;gap:10px;align-items:flex-end;right:64px}
.cap.attract{bottom:120px}.cap.board{top:790px}
.chip{font:500 22px M;letter-spacing:.12em;color:#eae6da;background:rgba(10,13,18,.86);border-right:4px solid #e8ff4a;padding:12px 18px}
.chip.ice{border-color:#5fd4ff}.chip.flare{border-color:#ff5a36}
.end{position:absolute;inset:0;background:#0a0d12;color:#eae6da;display:flex;flex-direction:column;justify-content:center;padding:0 160px;box-sizing:border-box}
.end h1{font:800 260px/0.9 B;margin:0;letter-spacing:.01em}
.end .tag{font:600 46px B;color:#5fd4ff;letter-spacing:.06em;margin:18px 0 56px}
.end .row{font:500 30px M;color:#eae6da;margin:8px 0}.end .row b{color:#e8ff4a;font-weight:700}
.end .small{font:500 20px M;color:#7d8794;margin-top:56px;letter-spacing:.08em}
`;
const overlays = [
  { id: 'cap-intro', from: 0.6, to: 9.5, html: `<div class="cap attract"><div class="chip">REAL BUILD · REAL-TIME PLAY BY AN AUTOMATED TEST BOT</div><div class="chip ice">NETWORK OFF · RUNNING FROM THE SERVICE WORKER</div></div>` },
  { id: 'cap-board', from: oB + 0.2, to: oC - 0.2, html: `<div class="cap board"><div class="chip ice">SECOND SCREEN · ?board=1 · SAME MACHINE · NO NETWORK</div><div class="chip flare">EARLIER BOARD ENTRIES ARE SIMULATED FOR THIS DEMO</div></div>` },
  { id: 'end', from: oEnd, to: total, html: `<div class="end"><h1>SCOUTED</h1><div class="tag">A 60-SECOND AIM COMBINE FOR ESPORTS EVENT BOOTHS</div><div class="row"><b>PLAY</b>&nbsp; yan-debuger.github.io/scouted</div><div class="row"><b>CODE</b>&nbsp; github.com/yan-debuger/scouted · MIT</div><div class="row"><b>BUILT WITH</b>&nbsp; JetBrains WebStorm + Junie · TypeScript · Vite</div><div class="small">INDEPENDENT FAN PROJECT · PRO BASELINES ARE ILLUSTRATIVE, NOT REAL PLAYER DATA</div></div>` }
];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
for (const o of overlays) {
  const f = join(WORK, `${o.id}.html`);
  writeFileSync(f, `<!doctype html><html lang="en"><meta charset="utf-8"><style>${css}</style><body>${o.html}</body></html>`);
  await page.goto(`file://${f}`);
  await page.evaluate(() => document.fonts.ready);
  o.png = join(WORK, `${o.id}.png`);
  await page.screenshot({ path: o.png, omitBackground: true });
}
await browser.close();

// ---- ffmpeg ----
const inputs = ['-i', join(RAW, 'game.webm'), '-i', join(RAW, 'board.webm')];
overlays.forEach((o) => inputs.push('-loop', '1', '-t', String(total), '-i', o.png));
lines.forEach((l) => inputs.push('-i', l.file));
const nO = overlays.length;
const seg = (src, s, label) => `[${src === 'game' ? 0 : 1}:v]trim=${s.from.toFixed(3)}:${s.to.toFixed(3)},setpts=PTS-STARTPTS,fps=25,format=yuv420p[${label}]`;
let fc = [
  `[0:v]split=2[g1][g2]`,
  `[g1]trim=${A.from.toFixed(3)}:${A.to.toFixed(3)},setpts=PTS-STARTPTS,fps=25,format=yuv420p[a]`,
  seg('board', B, 'b'),
  `[g2]trim=${C.from.toFixed(3)}:${C.to.toFixed(3)},setpts=PTS-STARTPTS,fps=25,format=yuv420p[c]`,
  `color=c=0x0a0d12:s=1920x1080:r=25:d=${END}[e]`,
  `[a][b][c][e]concat=n=4:v=1:a=0[v0]`
];
let last = 'v0';
overlays.forEach((o, i) => {
  const fade = `[${2 + i}:v]format=rgba,fade=t=in:st=${o.from.toFixed(2)}:d=0.35:alpha=1,fade=t=out:st=${(o.to - 0.35).toFixed(2)}:d=0.35:alpha=1[o${i}]`;
  fc.push(fade, `[${last}][o${i}]overlay=0:0:enable='between(t,${o.from.toFixed(2)},${o.to.toFixed(2)})'[v${i + 1}]`);
  last = `v${i + 1}`;
});
fc.push(`[${last}]fade=t=in:st=0:d=0.6,fade=t=out:st=${(total - 0.8).toFixed(2)}:d=0.8[vout]`);
lines.forEach((l, i) => { const ms = Math.round(l.at * 1000); fc.push(`[${2 + nO + i}:a]adelay=${ms}|${ms}[n${i}]`); });
fc.push(`${lines.map((_, i) => `[n${i}]`).join('')}amix=inputs=${lines.length}:normalize=0,apad,atrim=0:${total.toFixed(2)}[aout]`);

execFileSync(FF, ['-v', 'error', '-y', ...inputs, '-filter_complex', fc.join(';'), '-map', '[vout]', '-map', '[aout]',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '25', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-t', total.toFixed(2), OUT], { stdio: 'inherit' });
console.log(`→ ${OUT} (${total.toFixed(1)} s)`);

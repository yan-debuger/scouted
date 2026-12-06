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
// Tight cut: cold open on action, one-click start, reaction trimmed to the first and last trials,
// full flick drill, tracking trimmed, card reveal, split screen while signing, phone shot from the QR link,
// reset to attract, JetBrains slide, end card.
const rc = T.rclicks;
const segs = [
  { kind: 'g', from: T.flick + 5.0, to: T.flick + 6.4 },        // cold open: a flick hit
  { kind: 'g', from: T.track + 5.0, to: T.track + 6.4 },        // tracer locked on
  { kind: 'g', from: T.results + 0.5, to: T.results + 2.3 },    // card + stamp
  { kind: 'g', from: T.click - 2.4, to: rc[0] + 1.0, tag: 'start' }, // attract → click → drill 1 intro → first trial (with the early click)
  { kind: 'g', from: rc[rc.length - 1] - 2.6, to: T.track + 4.5, tag: 'mid' }, // last reaction trial → full flick drill → tracking start
  { kind: 'g', from: T.results - 4.0, to: T.results + 4.2, tag: 'card' }, // end of tracking → card reveal
  { kind: 'split', from: T.results + 4.2, to: T.save + 4.0 },   // player signs and saves | booth board updates live
  { kind: 'phone', from: T.save + 0.5, len: 6.0 },              // QR link opened on a phone (left: the card with its QR, before "next player")
  { kind: 'g', from: T.next - 0.9, to: Math.min(T.end, T.next + 4.5), tag: 'reset' }, // next player → attract with the new #1
  { kind: 'jb', len: 9.0 },
  { kind: 'end', len: 5.5 }
];
let o = 0;
for (const sg of segs) { sg.len = sg.len ?? sg.to - sg.from; sg.out = o; o += sg.len; }
const total = o;
const seg = (k) => segs.find((x) => x.tag === k || x.kind === k);
/** Output time of a source moment, inside the segment that shows it. */
const at = (srcT) => { const sg = segs.find((x) => x.kind === 'g' && x.tag && srcT >= x.from && srcT <= x.to); if (!sg) throw new Error(`source ${srcT} not in the edit`); return sg.out + srcT - sg.from; };
const oSplit = seg('split').out, oPhone = seg('phone').out, oReset = seg('reset').out, oJ = seg('jb').out, oEnd = seg('end').out;

// ---- Narration (script: docs/video-script.md) ----
const lines = [
  { id: 'n1', at: 0.3, text: 'Sixty seconds. Mouse only. Every fan in line leaves with a pro-style scouting card.' },
  { id: 'n2', before: at(T.reaction), text: 'One click starts the combine. No tutorial.' },
  { id: 'n3', at: at(T.reaction) + 0.2, text: 'Drill one: reaction. Click the instant it turns blue. Jump the gun, and it costs you.' },
  { id: 'n4', at: at(T.flick) + 0.2, text: 'Drill two: flicks. Fourteen targets, smaller and faster as you go.' },
  { id: 'n5', at: at(T.track) + 0.2, text: 'Drill three: tracking. Hold fire on a strafing target.' },
  { id: 'n6', at: at(T.results) + 0.3, text: 'Then the scouting report: a role, a tier, and each drill against an illustrative pro baseline.' },
  { id: 'n7', at: oSplit + 0.4, text: 'The booth screen updates live as you sign. No server, no Wi-Fi. This run was recorded offline.' },
  { id: 'n7b', at: oPhone + 0.3, text: 'Scan the code, and the card opens on your phone, straight from the link.' },
  { id: 'n8', at: oReset + 0.3, text: 'Then it resets for the next player.' },
  { id: 'n9', at: oJ + 0.3, text: "JetBrains WebStorm's inspector checked every milestone, and Junie, JetBrains' coding agent, built and tested parts of the game." },
  { id: 'n10', at: oEnd + 0.4, text: 'SCOUTED. Built for the booth.' }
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
.split .lab{position:absolute;top:226px;font:500 22px M;letter-spacing:.12em;color:#eae6da}
.split .l{left:16px;border-left:4px solid #e8ff4a;padding-left:12px}.split .r{left:960px;border-left:4px solid #5fd4ff;padding-left:12px}
.split .ph{left:40px;top:950px;border-left:4px solid #ff5a36;padding-left:12px}
.split .note{position:absolute;top:822px;left:960px;font:500 20px M;letter-spacing:.1em;color:#ff5a36}
.jb{position:absolute;inset:0;background:#0a0d12;color:#eae6da;padding:110px 120px;box-sizing:border-box}
.jb .hd{font:600 34px B;letter-spacing:.12em;color:#5fd4ff;margin-bottom:48px}
.jb .cols{display:flex;gap:56px}.jb .col{flex:1}
.jb h2{font:800 84px/1 B;margin:0 0 26px}.jb h2 span{font:600 32px B;color:#7d8794;letter-spacing:.06em;margin-left:14px}
.jb .term{font:500 25px/1.75 M;background:#111720;border-left:4px solid #e8ff4a;padding:28px 32px;min-height:340px}
.jb .term b{color:#e8ff4a;font-weight:700}
.jb p{font:500 22px M;color:#7d8794;letter-spacing:.08em}
`;
const jbHtml = `<div class="jb"><div class="hd">BUILT WITH JETBRAINS TOOLS · EVERY RUN ARCHIVED IN THE REPO</div><div class="cols">
<div class="col"><h2>WebStorm <span>inspect.sh, headless</span></h2><div class="term">$ scripts/webstorm-inspect.sh baseline<br>39 findings in project files<br><b>JSDeprecatedSymbols</b> escape()/unescape() in card.ts<br><b>DuplicatedCode</b> particle spawn in fx.ts<br><b>FieldCanBeMadeReadonly</b> ×6<br><b>JSUnusedGlobalSymbols</b> tick(), stamp() never wired in<br>→ fixed in 09b0373, re-run archived</div><p>docs/jetbrains-runs/</p></div>
<div class="col"><h2>Junie <span>coding agent, CLI</span></h2><div class="term">$ junie --max-steps=40 --task "unit tests for leaderboard.ts"<br><b>Created</b> tests/leaderboard.test.ts (6 tests)<br>$ junie --max-steps=50 --task "tracking: feedback<br>&nbsp;&nbsp;when a held lock breaks, with tests"<br><b>Updated</b> stages/track.ts, core/audio.ts<br><b>Created</b> tests/track.test.ts (6 tests)<br><b>Ran</b> tsc + vitest → 25 passing · $0.00<br>→ reviewed, merged</div><p>docs/junie-runs/</p></div></div></div>`;
const overlays = [
  { id: 'cap-intro', from: seg('start').out + 0.3, to: seg('start').out + 6.5, html: `<div class="cap attract"><div class="chip">REAL BUILD · REAL-TIME PLAY BY AN AUTOMATED TEST BOT</div><div class="chip ice">NETWORK OFF · RUNNING FROM THE SERVICE WORKER</div><div class="chip flare">BOARD ENTRIES BEFORE THIS RUN ARE SIMULATED</div></div>` },
  { id: 'split', from: oSplit, to: oPhone, fadeIn: 0.2, html: `<div class="split"><div class="lab l">PLAYER SCREEN</div><div class="lab r">BOOTH SCREEN · ?board=1 · SAME MACHINE · NO NETWORK</div><div class="note">EARLIER BOARD ENTRIES ARE SIMULATED FOR THIS DEMO</div></div>` },
  { id: 'phone', from: oPhone, to: oReset, fadeIn: 0.2, html: `<div class="split"><div class="lab l">PLAYER SCREEN · CARD WITH QR CODE</div><div class="lab ph">RIGHT: THE QR LINK OPENED ON A PHONE · CARD DECODED FROM THE LINK, NO SERVER</div></div>` },
  { id: 'jb', from: oJ, to: oEnd, html: jbHtml },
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
// Each cut is its own seeked input (one decoder per segment): a single input split many ways and trimmed
// out of order makes ffmpeg hand later branches the wrong frames.
const inputs = [];
const addIn = (file, from, len) => { inputs.push('-ss', from.toFixed(3), '-t', (len + 0.2).toFixed(3), '-i', file); return inputs.filter((x) => x === '-i').length - 1; };
const GAME = join(RAW, 'game.webm'), BOARD = join(RAW, 'board.webm'), PHONE = join(RAW, 'phone.webm');
const fc = [];
const parts = [];
const clip = (idx, len, label, extra = '') => `[${idx}:v]trim=0:${len.toFixed(3)},setpts=PTS-STARTPTS,fps=25${extra},format=yuv420p[${label}]`;
segs.forEach((sg, i) => {
  const L = `s${i}`;
  if (sg.kind === 'g') fc.push(clip(addIn(GAME, sg.from, sg.len), sg.len, L));
  else if (sg.kind === 'split') {
    fc.push(clip(addIn(GAME, sg.from, sg.len), sg.len, `${L}g`, ',scale=944:531'),
      clip(addIn(BOARD, sg.from - T.boardOffset, sg.len), sg.len, `${L}b`, ',scale=944:531'),
      `color=c=0x0a0d12:s=1920x1080:r=25:d=${sg.len.toFixed(3)}[${L}k]`,
      `[${L}k][${L}g]overlay=16:274[${L}1]`, `[${L}1][${L}b]overlay=960:274,format=yuv420p[${L}]`);
  } else if (sg.kind === 'phone') {
    fc.push(clip(addIn(GAME, sg.from, sg.len), sg.len, `${L}g`, ',scale=1152:648'),
      clip(addIn(PHONE, 0, sg.len), sg.len, `${L}p`, ',scale=-2:900'),
      `color=c=0x0a0d12:s=1920x1080:r=25:d=${sg.len.toFixed(3)}[${L}k]`,
      `color=c=0x2a313b:s=456x940:r=25:d=${sg.len.toFixed(3)}[${L}f]`,
      `[${L}k][${L}g]overlay=40:274[${L}1]`, `[${L}1][${L}f]overlay=1360:120[${L}2]`, `[${L}2][${L}p]overlay=1380:140:shortest=0,format=yuv420p[${L}]`);
  } else fc.push(`color=c=0x0a0d12:s=1920x1080:r=25:d=${sg.len.toFixed(3)},format=yuv420p[${L}]`);
  parts.push(`[${L}]`);
});
const OV0 = inputs.filter((x) => x === '-i').length; // first overlay input
overlays.forEach((o) => inputs.push('-loop', '1', '-t', String(total), '-i', o.png));
lines.forEach((l) => inputs.push('-i', l.file));
const nO = overlays.length;
fc.push(`${parts.join('')}concat=n=${parts.length}:v=1:a=0[v0]`);
let last = 'v0';
overlays.forEach((o, i) => {
  const fin = o.fadeIn ?? 0.35;
  const fade = `[${OV0 + i}:v]format=rgba,fade=t=in:st=${o.from.toFixed(2)}:d=${fin}:alpha=1,fade=t=out:st=${(o.to - 0.35).toFixed(2)}:d=0.35:alpha=1[o${i}]`;
  fc.push(fade, `[${last}][o${i}]overlay=0:0:enable='between(t,${o.from.toFixed(2)},${o.to.toFixed(2)})'[v${i + 1}]`);
  last = `v${i + 1}`;
});
fc.push(`[${last}]fade=t=in:st=0:d=0.6,fade=t=out:st=${(total - 0.8).toFixed(2)}:d=0.8[vout]`);
lines.forEach((l, i) => { const ms = Math.round(l.at * 1000); fc.push(`[${OV0 + nO + i}:a]adelay=${ms}|${ms}[n${i}]`); });
fc.push(`${lines.map((_, i) => `[n${i}]`).join('')}amix=inputs=${lines.length}:normalize=0,apad,atrim=0:${total.toFixed(2)}[aout]`);

execFileSync(FF, ['-v', 'error', '-y', ...inputs, '-filter_complex', fc.join(';'), '-map', '[vout]', '-map', '[aout]',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '25', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-t', total.toFixed(2), OUT], { stdio: 'inherit' });
console.log(`→ ${OUT} (${total.toFixed(1)} s)`);

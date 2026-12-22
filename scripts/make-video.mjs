#!/usr/bin/env node
/**
 * Edits the demo video (v4) from the footage recorded by app/e2e/video.spec.ts.
 *   1. VIDEO=1 npx playwright test video        (in app/)  → docs/demo/raw/ (stepped 60 fps frames, game audio)
 *   2. node scripts/music-bed.mjs && node scripts/music-bed.mjs sting   → docs/demo/work/{bed,sting}.wav
 *   3. hyperframes render (in video/endcard/ and video/jetbrains/)      → docs/demo/work/{endcard,jetbrains}.mp4
 *   4. node scripts/make-video.mjs                                      → docs/demo/scouted-demo.mp4
 * Picture: 1920×1080 at 60 fps. Sound: the game's own Web Audio (rendered on the recording's frame clock, cut
 * with the picture), an original bed made from the game's synth voices under the non-gameplay parts, and
 * narration from an open-source text-to-speech model running locally (scripts/tts.py via mlx-audio: one continuous
 * read cut into lines; set TTS_PYTHON to that venv's python; TTS=say falls back to macOS `say`). Bed and game sound duck under the narration; the mix
 * is levelled to -14 LUFS, -1.5 dBTP. Captions are rendered with the game's fonts in headless Chromium, the
 * JetBrains slide and end card in HyperFrames; ffmpeg cuts, overlays and mixes. Needs FFMPEG (ffmpeg with libx264) or ffmpeg on PATH.
 * FRAMES_DIR: where the recording wrote the game frames (default docs/demo/raw/frames).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'docs/demo/raw');
const WORK = join(ROOT, 'docs/demo/work');
const OUT = join(ROOT, 'docs/demo/scouted-demo.mp4');
const FF = process.env.FFMPEG || 'ffmpeg';
const TTS = process.env.TTS || 'local';
const TTS_PYTHON = process.env.TTS_PYTHON || 'python3';
const FRAMES = process.env.FRAMES_DIR || join(RAW, 'frames');
const FPS = 60;
mkdirSync(WORK, { recursive: true });
const ff = (args) => execFileSync(FF, ['-v', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
const probe = (f) => { try { execFileSync(FF, ['-hide_banner', '-i', f], { stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return e.stderr.toString(); } return ''; };
const durOf = (f) => { const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(probe(f)); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0; };
const newer = (out, src) => existsSync(out) && statSync(out).mtimeMs > statSync(src).mtimeMs;

const T = JSON.parse(readFileSync(join(RAW, 'timeline.json'), 'utf8'));

// ---- Masters from the stepped recording ----
const GAME = join(RAW, 'game60.mp4'), THEMED = join(RAW, 'theme60.mp4'), BOARD = join(RAW, 'board30.mp4'), GAUDIO = join(RAW, 'game-audio.wav'), PHONE = join(RAW, 'phone.webm');
const x264 = ['-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
if (!newer(GAME, join(RAW, 'timeline.json'))) ff(['-framerate', String(FPS), '-i', join(FRAMES, '%06d.jpg'), ...x264, GAME]);
if (!newer(THEMED, join(RAW, 'timeline.json'))) ff(['-framerate', String(FPS), '-i', join(RAW, 'theme-frames/%06d.jpg'), ...x264, THEMED]);
const boardFirst = Number(readdirSync(join(RAW, 'board-frames')).filter((f) => f.endsWith('.jpg')).sort()[0].slice(0, 6));
T.boardOffset = boardFirst / FPS; // board-frames hold every 2nd frame from here on
if (!newer(BOARD, join(RAW, 'timeline.json'))) ff(['-framerate', String(FPS / 2), '-pattern_type', 'glob', '-i', join(RAW, 'board-frames/*.jpg'), ...x264, BOARD]);
if (!newer(GAUDIO, join(RAW, 'timeline.json'))) {
  const ms = Math.round(T.audioStart * 1000);
  ff(['-f', 's16le', '-ar', String(T.audioRate), '-ac', '2', '-i', join(RAW, 'game-audio.s16'), '-af', `adelay=${ms}|${ms}`, GAUDIO]);
}
const ENDCARD = join(WORK, 'endcard.mp4'), JBSLIDE = join(WORK, 'jetbrains.mp4'), BED = join(WORK, 'bed.wav'), STING = join(WORK, 'sting.wav');
for (const f of [ENDCARD, JBSLIDE, BED, STING, PHONE]) if (!existsSync(f)) throw new Error(`missing ${f} (see the steps at the top of this file)`);

// ---- Edit decision list (seconds on the recording's frame clock) ----
// Cold open on action, one-click start, reaction trimmed to its first and last trials, the full flick drill,
// tracking start and its weaving last stretch, card reveal, split screen while signing, phone shot from the QR
// link, reset to attract, JetBrains slide, end card.
const rc = T.rclicks;
const segs = [
  { kind: 'g', from: T.flick + 5.0, to: T.flick + 6.4 },        // cold open: flick hits on a streak
  { kind: 'g', from: T.track + 8.0, to: T.track + 9.4 },        // tracer locked on
  { kind: 'g', from: T.results + 0.5, to: T.results + 2.3 },    // card + stamp
  { kind: 'g', from: T.click - 2.4, to: rc[0] + 1.0, tag: 'start' }, // attract → click → drill 1 intro → first trial (with the early click)
  { kind: 'g', from: rc[rc.length - 1] - 1.9, to: T.track + 4.5, tag: 'mid' }, // last reaction trial → full flick drill → tracking start
  { kind: 'g', from: T.results - 4.0, to: T.results + 4.2, tag: 'card' }, // weaving end of tracking → pace marker → card reveal
  { kind: 'split', from: T.results + 4.2, to: T.save + 2.8 },   // player signs and saves | booth board updates live
  { kind: 'phone', from: T.save + 0.5, len: 6.0 },              // QR link opened on a phone (left: the card with its QR)
  { kind: 'g', from: T.next - 0.9, to: T.next + 2.1, tag: 'reset' }, // next player → attract with ACE on the board
  { kind: 'theme', from: 0.2, len: 2.6 },                        // same start screen re-skinned by theme-demo.json
  { kind: 'jb', len: 9.0 },
  { kind: 'end', len: 5.0 }                                      // HyperFrames end card; the lock lands at +0.95
];
let o = 0;
for (const sg of segs) { sg.len = sg.len ?? sg.to - sg.from; sg.from = sg.from ?? 0; sg.out = o; o += sg.len; }
const total = o;
const seg = (k) => segs.find((x) => x.tag === k || x.kind === k);
/** Output time of a source moment, inside the segment that shows it. */
const at = (srcT) => { const sg = segs.find((x) => x.kind === 'g' && x.tag && srcT >= x.from && srcT <= x.to); if (!sg) throw new Error(`source ${srcT} not in the edit`); return sg.out + srcT - sg.from; };
const oTheme = seg('theme').out;
const oStart = seg('start').out, oSplit = seg('split').out, oPhone = seg('phone').out, oReset = seg('reset').out, oJ = seg('jb').out, oEnd = seg('end').out;
const LOCK = oEnd + 0.95;

// ---- Narration (script: docs/video-script.md) ----
const lines = [
  { id: 'n1', at: 0.3, text: 'Sixty seconds. Mouse only. Every fan leaves with a pro-style scouting card.' },
  { id: 'n2', before: at(T.reaction), text: 'One click starts the combine. No tutorial.' },
  { id: 'n3', at: at(T.reaction) + 0.2, text: 'Drill one: reaction. Click the instant it turns blue. Jump the gun, and it costs you.' },
  { id: 'n4', at: at(T.flick) + 0.2, text: 'Drill two: flicks. Fourteen targets, smaller and faster as you go.' },
  { id: 'n5', at: at(T.track) + 0.2, text: 'Drill three: tracking. Stay on the moving target. Near the end, it speeds up and weaves.' },
  { id: 'n6', at: at(T.results) - 1.5, text: 'Your scouting report.' },
  { id: 'n6b', at: at(T.results) + 0.7, text: 'A role, a tier, and every drill next to a sample pro baseline.' },
  { id: 'n7', at: oSplit + 0.3, text: 'The booth screen updates as you sign. No server. No Wi-Fi.' },
  { id: 'n7b', at: oPhone + 0.3, text: 'Scan the code to take your card with you, and challenge a friend.' },
  { id: 'n8', at: oReset + 0.3, text: 'Then it resets for the next player. One theme file restyles it for any event.' },
  { id: 'n9', at: oJ + 0.55, text: "WebStorm's inspector checked every milestone. Junie, the JetBrains coding agent, built and tested parts of the game." },
  { id: 'n10', at: LOCK + 0.15, text: 'Scouted. Built for the booth.' }
];
/** EBU R128 summary of a file: integrated loudness (LUFS) and true peak (dBFS). */
const meas = (f) => {
  const s = spawnSync(FF, ['-hide_banner', '-nostats', '-i', f, '-map', '0:a', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const sum = s.slice(s.lastIndexOf('Summary'));
  return { I: +/I:\s+(-?[\d.]+) LUFS/.exec(sum)[1], TP: +/Peak:\s+(-?[\d.]+) dBFS/.exec(sum)[1] };
};
// One continuous read, cut into lines by scripts/tts.py. TTS_TAKE picks the read; the choice is kept in work/lines.json.
const TAKE = process.env.TTS_TAKE || '';
const linesJson = JSON.stringify(lines.map(({ id, text }) => ({ id, text })));
const LINES = join(WORK, 'lines.json'), REPORT = join(WORK, 'tts-report.json');
if (TTS !== 'say') {
  const same = existsSync(LINES) && readFileSync(LINES, 'utf8') === linesJson && existsSync(REPORT);
  const tts = (...args) => execFileSync(TTS_PYTHON, [join(ROOT, 'scripts/tts.py'), ...args], { stdio: ['ignore', 'ignore', 'inherit'] });
  if (!same) { writeFileSync(LINES, linesJson); tts(LINES, WORK); }
  else if (TAKE && String(JSON.parse(readFileSync(REPORT, 'utf8')).take) !== TAKE) tts('cut', LINES, WORK, TAKE);
  const rep = JSON.parse(readFileSync(REPORT, 'utf8'));
  if (rep.match < 0.95) throw new Error(`the read dropped or changed words (${rep.match}): "${rep.heard}"`);
  console.log(`narration take ${rep.take}, pitch spread ${rep.spread_semitones} semitones`);
} else for (const l of lines) execFileSync('say', ['-v', process.env.VOICE || 'Samantha', '-o', join(WORK, `${l.id}.wav`), '--data-format=LEI16@24000', l.text]);
// The same voice chain and the same gain for every line, so the read keeps its own dynamics: 5% faster to fit the
// picture, rumble cut, a little less boxiness, a little more presence, light compression, de-ess.
const CHAIN = 'aresample=48000,atempo=1.05,highpass=f=75,equalizer=f=320:t=q:w=1.1:g=-2,equalizer=f=3600:t=q:w=0.9:g=1.5,acompressor=threshold=-22dB:ratio=2.5:attack=12:release=160:makeup=1,deesser=i=0.25';
const DRY = join(WORK, 'narration-dry.wav');
ff([...lines.flatMap((l) => ['-i', join(WORK, `${l.id}.wav`)]), '-filter_complex', `${lines.map((_, i) => `[${i}:a]`).join('')}concat=n=${lines.length}:v=0:a=1,${CHAIN}[a]`, '-map', '[a]', DRY]);
const voiceGain = -16 - meas(DRY).I;
for (const l of lines) {
  l.file = join(WORK, `${l.id}-48k.wav`);
  ff(['-i', join(WORK, `${l.id}.wav`), '-af', `${CHAIN},volume=${voiceGain.toFixed(2)}dB,alimiter=limit=0.8:level=disabled`, '-ar', '48000', '-ac', '2', l.file]);
  l.len = durOf(l.file);
}
let prevEnd = 0;
for (const l of lines) {
  if (l.before !== undefined) l.at = Math.max(prevEnd + 0.4, l.before - l.len - 0.3);
  if (l.at < prevEnd + 0.45) { console.warn(`! ${l.id} pushed from ${l.at.toFixed(2)} to ${(prevEnd + 0.45).toFixed(2)}`); l.at = prevEnd + 0.45; }
  prevEnd = l.at + l.len;
  console.log(`${l.id} ${l.at.toFixed(2)}–${prevEnd.toFixed(2)}s`);
}
if (prevEnd > total - 0.3) throw new Error(`narration runs past the end (${prevEnd.toFixed(1)} > ${total.toFixed(1)})`);

// ---- Captions, rendered with the game's fonts ----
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
.cap.attract{bottom:120px}
.chip{font:500 22px M;letter-spacing:.12em;color:#eae6da;background:rgba(10,13,18,.86);border-right:4px solid #e8ff4a;padding:12px 18px}
.chip.ice{border-color:#5fd4ff}.chip.flare{border-color:#ff5a36}
.split .lab{position:absolute;top:226px;font:500 22px M;letter-spacing:.12em;color:#eae6da}
.split .l{left:16px;border-left:4px solid #e8ff4a;padding-left:12px}.split .r{left:960px;border-left:4px solid #5fd4ff;padding-left:12px}
.split .ph{left:40px;top:950px;border-left:4px solid #ff5a36;padding-left:12px}
.split .note{position:absolute;top:822px;left:960px;font:500 20px M;letter-spacing:.1em;color:#ff5a36}
`;
const overlays = [
  { id: 'cap-intro', from: oStart + 0.3, to: oStart + 6.5, html: `<div class="cap attract"><div class="chip">REAL BUILD · PLAYED BY AN AUTOMATED TEST BOT · FILMED FRAME BY FRAME AT 60 FPS</div><div class="chip ice">NETWORK OFF · RUNNING FROM THE SERVICE WORKER</div><div class="chip flare">BOARD ENTRIES BEFORE THIS RUN ARE SIMULATED</div></div>` },
  { id: 'split', from: oSplit, to: oPhone, fadeIn: 0.2, html: `<div class="split"><div class="lab l">PLAYER SCREEN</div><div class="lab r">BOOTH SCREEN · ?board=1 · SAME MACHINE · NO NETWORK</div><div class="note">EARLIER BOARD ENTRIES ARE SIMULATED FOR THIS DEMO</div></div>` },
  { id: 'theme', from: oTheme, to: oTheme + 2.6, fadeIn: 0.15, html: `<div class="cap attract"><div class="chip">SAME BUILD · ?theme=demo · ONE JSON FILE, NO REBUILD</div></div>` },
  { id: 'phone', from: oPhone, to: oReset, fadeIn: 0.2, html: `<div class="split"><div class="lab l">PLAYER SCREEN · CARD WITH QR CODE</div><div class="lab ph">RIGHT: THE QR LINK OPENED ON A PHONE · CARD DECODED FROM THE LINK, NO SERVER</div></div>` },
];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
for (const ov of overlays) {
  const f = join(WORK, `${ov.id}.html`);
  writeFileSync(f, `<!doctype html><html lang="en"><meta charset="utf-8"><style>${css}</style><body>${ov.html}</body></html>`);
  await page.goto(`file://${f}`);
  await page.evaluate(() => document.fonts.ready);
  ov.png = join(WORK, `${ov.id}.png`);
  await page.screenshot({ path: ov.png, omitBackground: true });
}
await browser.close();

// ---- Picture ----
// Each cut is its own seeked input (one decoder per segment): a single input split many ways and trimmed
// out of order makes ffmpeg hand later branches the wrong frames.
const inputs = [];
const nIn = () => inputs.filter((x) => x === '-i').length;
const addIn = (file, from, len) => { inputs.push('-ss', from.toFixed(3), '-t', (len + 0.2).toFixed(3), '-i', file); return nIn() - 1; };
const fc = [];
const parts = [];
const clip = (idx, len, label, extra = '') => `[${idx}:v]trim=0:${len.toFixed(4)},setpts=PTS-STARTPTS,fps=${FPS}${extra},format=yuv420p[${label}]`;
const bg = (len, L, size = '1920x1080', c = '0x0a0d12') => `color=c=${c}:s=${size}:r=${FPS}:d=${len.toFixed(4)}[${L}]`;
segs.forEach((sg, i) => {
  const L = `s${i}`;
  if (sg.kind === 'g') fc.push(clip(addIn(GAME, sg.from, sg.len), sg.len, L));
  else if (sg.kind === 'split') {
    fc.push(clip(addIn(GAME, sg.from, sg.len), sg.len, `${L}g`, ',scale=944:531:flags=lanczos'),
      clip(addIn(BOARD, sg.from - T.boardOffset, sg.len), sg.len, `${L}b`, ',scale=944:531:flags=lanczos'),
      bg(sg.len, `${L}k`), `[${L}k][${L}g]overlay=16:274[${L}1]`, `[${L}1][${L}b]overlay=960:274,format=yuv420p[${L}]`);
  } else if (sg.kind === 'phone') {
    fc.push(clip(addIn(GAME, sg.from, sg.len), sg.len, `${L}g`, ',scale=1152:648:flags=lanczos'),
      clip(addIn(PHONE, (T.phoneReady ?? 1) + 0.3, sg.len), sg.len, `${L}p`, ',scale=-2:900'),
      bg(sg.len, `${L}k`), bg(sg.len, `${L}f`, '456x940', '0x2a313b'),
      `[${L}k][${L}g]overlay=40:274[${L}1]`, `[${L}1][${L}f]overlay=1360:120[${L}2]`, `[${L}2][${L}p]overlay=1380:140:shortest=0,format=yuv420p[${L}]`);
  } else if (sg.kind === 'end') fc.push(clip(addIn(ENDCARD, 0, sg.len), sg.len, L, ',tpad=stop_mode=clone:stop_duration=1'));
  else if (sg.kind === 'theme') fc.push(clip(addIn(THEMED, sg.from, sg.len), sg.len, L));
  else if (sg.kind === 'jb') fc.push(clip(addIn(JBSLIDE, 0, sg.len), sg.len, L, ',tpad=stop_mode=clone:stop_duration=1'));
  else fc.push(`${bg(sg.len, `${L}x`)};[${L}x]format=yuv420p[${L}]`);
  parts.push(`[${L}]`);
});
const OV0 = nIn();
overlays.forEach((ov) => inputs.push('-loop', '1', '-framerate', String(FPS), '-t', total.toFixed(3), '-i', ov.png));
fc.push(`${parts.join('')}concat=n=${parts.length}:v=1:a=0[v0]`);
let last = 'v0';
overlays.forEach((ov, i) => {
  const fin = ov.fadeIn ?? 0.35;
  fc.push(`[${OV0 + i}:v]format=rgba,fade=t=in:st=${ov.from.toFixed(3)}:d=${fin}:alpha=1,fade=t=out:st=${(ov.to - 0.35).toFixed(3)}:d=0.35:alpha=1[o${i}]`,
    `[${last}][o${i}]overlay=0:0:enable='between(t,${ov.from.toFixed(3)},${ov.to.toFixed(3)})'[v${i + 1}]`);
  last = `v${i + 1}`;
});
fc.push(`[${last}]fade=t=in:st=0:d=0.15,fade=t=out:st=${(total - 0.5).toFixed(3)}:d=0.5,trim=0:${total.toFixed(4)}[vout]`);

// ---- Sound ----
// Game sound: cut with the same in/out points as the picture (the split and phone shots carry the player
// screen's sound); silent under the slide and the end card.
const ga = [];
segs.forEach((sg, i) => {
  const L = `a${i}`;
  if (sg.kind === 'g' || sg.kind === 'split' || sg.kind === 'phone') {
    const idx = addIn(GAUDIO, sg.from, sg.len);
    fc.push(`[${idx}:a]atrim=0:${sg.len.toFixed(4)},asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo,afade=t=in:d=0.012,afade=t=out:st=${(sg.len - 0.012).toFixed(4)}:d=0.012[${L}]`);
  } else fc.push(`anullsrc=r=48000:cl=stereo,atrim=0:${sg.len.toFixed(4)}[${L}]`);
  ga.push(`[${L}]`);
});
fc.push(`${ga.join('')}concat=n=${ga.length}:v=0:a=1[game]`);
// Bed: under the cold open and the attract screen (fading out on the start click, where the drills' own pulse
// takes over), then back from the card reveal to the end card's lock.
const oClick = at(T.click), oReveal = at(T.results);
const bedIdx = nIn(); inputs.push('-stream_loop', '-1', '-i', BED);
const bedLvl = 0.55;
fc.push(`[${bedIdx}:a]atrim=0:${total.toFixed(3)},asetpts=PTS-STARTPTS,volume='${bedLvl}*(if(lt(t,${oClick.toFixed(3)}),1,if(lt(t,${(oClick + 0.8).toFixed(3)}),1-(t-${oClick.toFixed(3)})/0.8,0)) + if(between(t,${oReveal.toFixed(3)},${LOCK.toFixed(3)}),min(1,(t-${oReveal.toFixed(3)})/1.2)*if(lt(t,${oJ.toFixed(3)}),0.75,1),0) + if(between(t,${LOCK.toFixed(3)},${(LOCK + 1.0).toFixed(3)}),1-(t-${LOCK.toFixed(3)}),0))':eval=frame[bed]`);
// Sting on the end card's lock.
const stIdx = nIn(); inputs.push('-i', STING);
const stMs = Math.round(LOCK * 1000);
fc.push(`[${stIdx}:a]adelay=${stMs}|${stMs},volume=0.9[sting]`);
// Narration, then ducking: the bed drops ~9 dB and the game ~4 dB under the voice.
const N0 = nIn();
lines.forEach((l) => inputs.push('-i', l.file));
lines.forEach((l, i) => { const ms = Math.round(l.at * 1000); fc.push(`[${N0 + i}:a]adelay=${ms}|${ms}[n${i}]`); });
fc.push(`${lines.map((_, i) => `[n${i}]`).join('')}amix=inputs=${lines.length}:normalize=0,apad,atrim=0:${total.toFixed(3)},asplit=3[narr][sc1][sc2]`);
fc.push(`[bed][sc1]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=450:makeup=1[bedd]`);
fc.push(`[game][sc2]sidechaincompress=threshold=0.05:ratio=2.2:attack=30:release=300:makeup=1[gamed]`);
fc.push(`[gamed][bedd][narr][sting]amix=inputs=4:normalize=0:duration=first,atrim=0:${total.toFixed(3)}[aout]`);

// Pass 1: picture + raw mix. Pass 2: level the mix to -14 LUFS with a true-peak limiter, then mux.
const PIC = join(WORK, 'v4-picture.mp4'), MIX = join(WORK, 'v4-mix.wav');
ff([...inputs, '-filter_complex', fc.join(';'), '-map', '[vout]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', String(FPS),
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-t', total.toFixed(3), PIC,
  '-map', '[aout]', '-c:a', 'pcm_s24le', '-ar', '48000', '-t', total.toFixed(3), MIX]);
const I0 = meas(MIX).I;
const gain = -14 - I0;
ff(['-i', PIC, '-i', MIX, '-filter_complex', `[1:a]volume=${gain.toFixed(2)}dB,alimiter=limit=0.74:attack=1:release=60:level=disabled,aresample=48000[a]`, '-map', '0:v', '-map', '[a]',
  '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', OUT]);
const after = meas(OUT);
console.log(`mix ${I0} LUFS → gain ${gain.toFixed(2)} dB → ${after.I} LUFS, true peak ${after.TP} dBFS`);
writeFileSync(join(WORK, 'edl.json'), JSON.stringify({ total, segs: segs.map(({ kind, tag, from, len, out }) => ({ kind, tag, from, len, out })), lines: lines.map(({ id, at, len, text }) => ({ id, at, len, text })), lock: LOCK }, null, 2));
console.log(`→ ${OUT} (${total.toFixed(2)} s)`);

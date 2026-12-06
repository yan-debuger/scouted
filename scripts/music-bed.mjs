#!/usr/bin/env node
/**
 * Renders the demo video's music bed: an original piece built only from the game's own synth voices
 * (the sine kick, noise hats and triangle tones of app/src/core/audio.ts), so nothing is sampled or
 * licensed. Rendered offline in headless Chromium's OfflineAudioContext.
 *   node scripts/music-bed.mjs [seconds=72] [bpm=112]   → docs/demo/work/bed.wav (48 kHz stereo)
 *   node scripts/music-bed.mjs sting                    → docs/demo/work/sting.wav (the end card's lock: the
 *                                                         game's streak hit + stamp, with an A-minor chord tail)
 * Shape: 2 bars pad + bass, then the groove (kick, hats, arp) from bar 3; Am – F – C – G, two bars each.
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STING = process.argv[2] === 'sting';
const OUT = join(ROOT, `docs/demo/work/${STING ? 'sting' : 'bed'}.wav`);
const secs = STING ? 3 : Number(process.argv[2] || 72), bpm = Number(process.argv[3] || 112);
mkdirSync(dirname(OUT), { recursive: true });

const { chromium } = createRequire(join(ROOT, 'app/package.json'))('@playwright/test');
const browser = await chromium.launch();
const page = await browser.newPage();
const pcm = await page.evaluate(async ({ secs, bpm, sting }) => {
  const SR = 48000, ctx = new OfflineAudioContext(2, SR * secs, SR);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
  const master = ctx.createGain(); master.gain.value = 0.5;
  master.connect(comp).connect(ctx.destination);
  // A short stereo room so the dry synth voices sit back under a voice.
  const conv = ctx.createConvolver(), ir = ctx.createBuffer(2, SR * 1.6, SR);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); }
  conv.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.22; conv.connect(wet).connect(master);
  const noiseBuf = ctx.createBuffer(1, SR, SR); { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1; }
  const out = (node, send = 0.3, pan = 0) => { const p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p); p.connect(master); if (send) { const s = ctx.createGain(); s.gain.value = send; p.connect(s).connect(conv); } };
  const tone = (t, f, dur, type, vol, slide, send, pan) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); out(g, send, pan); o.start(t); o.stop(t + dur + 0.05);
  };
  const noise = (t, dur, vol, freq, q, type, send = 0.1, pan = 0) => {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g); out(g, send, pan); s.start(t, rnd() * 0.5); s.stop(t + dur + 0.02);
  };
  const pad = (t, freqs, dur, vol) => {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1100, t + dur * 0.6); f.frequency.linearRampToValueAtTime(600, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.9); g.gain.setValueAtTime(vol, t + dur - 0.6); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.2);
    f.connect(g); out(g, 0.5);
    for (const fr of freqs) for (const det of [-7, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.3); }
  };
  const A = 220, st = (n) => A * Math.pow(2, n / 12);
  if (sting) {
    const base = (620 + 520) * Math.pow(2, 2 / 12);                    // hit(q=1, streak 3)
    tone(0.03, base * 2, 0.12, 'triangle', 0.07, undefined, 0.3, 0);
    tone(0, base, 0.09, 'square', 0.13, base * 1.9, 0.3, 0);
    noise(0, 0.07, 0.25, 5200, 0.8, 'bandpass', 0.2, 0);
    tone(0, 110, 0.12, 'sine', 0.35, 50, 0, 0);
    tone(0.02, 90, 0.2, 'sine', 0.5, 40, 0, 0);                          // stamp
    noise(0.02, 0.12, 0.3, 1800, 0.7, 'bandpass', 0.3, 0);
    [0, 3, 7, 14].forEach((n, i) => tone(0.06 + i * 0.03, st(n) * 2, 1.6, 'triangle', 0.06, undefined, 0.6, i % 2 ? 0.3 : -0.3));
    tone(0.06, st(0) / 2, 1.4, 'sine', 0.2, undefined, 0, 0);
  }
  if (!sting) {
  // chord roots (semitones from A3) and triads
  const prog = [[0, [0, 3, 7]], [-4, [-4, 0, 3]], [3, [3, 7, 10]], [-2, [-2, 2, 5]]]; // Am F C G
  const beat = 60 / bpm, bar = beat * 4;
  const bars = Math.floor(secs / bar);
  for (let b = 0; b < bars; b++) {
    const t0 = b * bar, [root, triad] = prog[Math.floor(b / 2) % 4];
    if (b % 2 === 0) pad(t0, triad.map((n) => st(n) / 2), bar * 2, 0.035);
    // bass: root on 1 and the "and" of 2, an octave below
    for (const [w, n] of [[0, 0], [1.5, 0], [2.5, 7], [3.5, 0]]) tone(t0 + w * beat, st(root + n) / 4, beat * 0.9, 'sine', 0.22, undefined, 0, 0);
    if (b < 2) continue;
    for (let i = 0; i < 8; i++) {
      const t = t0 + i * beat / 2;
      if (i === 0 || i === 4) tone(t, 70, 0.16, 'sine', 0.42, 38, 0.05, 0);          // the game's kick
      if (i % 2 === 1) noise(t, 0.03, 0.05, 9000, 1, 'highpass', 0.1, 0.2);           // the game's hat
      if (i === 4) noise(t, 0.09, 0.06, 1500, 0.9, 'bandpass', 0.35, -0.1);            // the game's snare
    }
    // arp in triangle, like the game's reveal tones; sixteenths from bar 5
    if (b >= 4) {
      const pat = [0, 1, 2, 1, 0, 2, 1, 2];
      for (let i = 0; i < 8; i++) {
        const n = triad[pat[i]] + (i === 6 ? 12 : 0);
        tone(t0 + i * beat / 2, st(n) * 2, beat * 0.45, 'triangle', 0.045, undefined, 0.45, i % 2 ? 0.35 : -0.35);
      }
    }
  }
  }
  const buf = await ctx.startRendering();
  const L = buf.getChannelData(0), R = buf.getChannelData(1), i16 = new Int16Array(L.length * 2);
  for (let i = 0; i < L.length; i++) { i16[2 * i] = Math.max(-1, Math.min(1, L[i])) * 32767; i16[2 * i + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
  const u8 = new Uint8Array(i16.buffer); let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}, { secs, bpm, sting: STING });
await browser.close();

const data = Buffer.from(pcm, 'base64');
const hdr = Buffer.alloc(44);
hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + data.length, 4); hdr.write('WAVE', 8); hdr.write('fmt ', 12);
hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(2, 22); hdr.writeUInt32LE(48000, 24);
hdr.writeUInt32LE(48000 * 4, 28); hdr.writeUInt16LE(4, 32); hdr.writeUInt16LE(16, 34); hdr.write('data', 36); hdr.writeUInt32LE(data.length, 40);
writeFileSync(OUT, Buffer.concat([hdr, data]));
console.log(`→ ${OUT} (${secs} s${STING ? '' : `, ${bpm} BPM`})`);

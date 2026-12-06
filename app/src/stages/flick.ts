import { C, text } from '../core/theme';
import { clamp, easeOutCubic, lerp } from '../core/rng';
import type { Press } from '../core/input';
import type { FlickResult } from '../scoring';
import type { Stage, StageCtx } from './types';

/**
 * FLICK — one target at a time, always spawned far from the crosshair so every kill is a real flick.
 * Difficulty ramps: targets shrink and live shorter as the stage goes on.
 */
interface Target { x: number; y: number; r: number; born: number; life: number }

export class Flick implements Stage<FlickResult> {
  readonly id = 'flick' as const;
  done = false;
  private n = 14;
  private i = 0;
  private tgt: Target | null = null;
  private gapUntil = 0;
  private times: number[] = [];
  private offsets: number[] = [];
  private misses = 0;
  private timeouts = 0;
  private trail: { x: number; y: number; t: number }[] = [];
  private streak = 0;
  private bestStreak = 0;

  constructor(private c: StageCtx) {}

  enter(now: number) { this.spawn(now); }

  private spawn(now: number) {
    const { w, h, unit, rng, input } = this.c;
    const k = this.i / (this.n - 1);
    const r = lerp(38, 19, k) * this.c.hit;
    // The first target gets extra time: players are still finding the crosshair after the reaction drill.
    const life = this.c.fast ? 4000 : lerp(1550, 760, Math.pow(k, 0.85)) + (this.i === 0 ? 600 : 0);
    const margin = 90 * unit + r;
    const px = input.x >= 0 ? input.x : w / 2, py = input.y >= 0 ? input.y : h / 2;
    const minD = Math.min(w, h) * 0.33;
    let x = w / 2, y = h / 2;
    for (let tries = 0; tries < 30; tries++) {
      x = rng.range(margin, w - margin);
      y = rng.range(margin + 40 * unit, h - margin);
      if (Math.hypot(x - px, y - py) >= minD) break;
    }
    this.tgt = { x, y, r, born: now, life };
  }

  update(now: number) {
    const t = this.tgt;
    if (!t) {
      if (now >= this.gapUntil) {
        if (this.i >= this.n) this.done = true; else this.spawn(now);
      }
      return;
    }
    if (now - t.born > t.life) {
      this.timeouts++;
      this.streak = 0;
      this.c.sfx.miss();
      this.c.fx.float(t.x, t.y, 'MISSED', C.dim);
      this.next(now);
    }
  }

  private next(now: number) {
    this.tgt = null;
    this.i++;
    this.gapUntil = now + (this.c.fast ? 30 : 140);
  }

  press(p: Press) {
    const t = this.tgt;
    const { sfx, fx } = this.c;
    if (!t) return;
    const d = Math.hypot(p.x - t.x, p.y - t.y);
    if (d <= t.r + 2) {
      const ms = p.t - t.born;
      const off = clamp(d / t.r);
      this.times.push(ms);
      this.offsets.push(off);
      const q = clamp((950 - ms) / 630) * 0.7 + (1 - off) * 0.3;
      sfx.hit(q, this.streak + 1);
      fx.burst(t.x, t.y, 26 + Math.round(q * 30), off < 0.35 ? C.volt : C.flare, 620, 3.5);
      fx.hitFlash(0.12 + q * 0.18, off < 0.35 ? C.volt : C.chalk);
      fx.kick(3 + q * 5);
      fx.ring(t.x, t.y, t.r, off < 0.35 ? C.volt : C.flare);
      this.streak++; this.bestStreak = Math.max(this.bestStreak, this.streak);
      const tag = off < 0.35 ? `HEAD ${Math.round(ms)}` : `${Math.round(ms)}`;
      fx.float(t.x, t.y, this.streak >= 3 ? `${tag}  ×${this.streak}` : tag, off < 0.35 ? C.volt : C.chalk);
      this.next(performance.now());
    } else {
      this.misses++;
      this.streak = 0;
      sfx.miss();
      fx.burst(p.x, p.y, 6, C.dim, 200, 2);
    }
  }

  release() {}

  result(): FlickResult {
    return { times: this.times, offsets: this.offsets, misses: this.misses, timeouts: this.timeouts, total: this.n };
  }
  progress() { return this.i / this.n; }
  probe() { return this.tgt ? { state: 'target', x: this.tgt.x, y: this.tgt.y, r: this.tgt.r } : { state: 'gap' }; }

  draw(g: CanvasRenderingContext2D, now: number) {
    const { input, unit, w, h } = this.c;
    // crosshair motion trail (shows the flick path — satisfying and readable from the queue)
    if (input.x >= 0) {
      this.trail.push({ x: input.x, y: input.y, t: now });
      while (this.trail.length && now - this.trail[0].t > 120) this.trail.shift();
      if (this.trail.length > 1) {
        g.save();
        g.strokeStyle = C.ice; g.lineCap = 'round';
        for (let i = 1; i < this.trail.length; i++) {
          const a = 1 - (now - this.trail[i].t) / 120;
          g.globalAlpha = a * 0.5; g.lineWidth = 4 * a * unit;
          g.beginPath(); g.moveTo(this.trail[i - 1].x, this.trail[i - 1].y); g.lineTo(this.trail[i].x, this.trail[i].y); g.stroke();
        }
        g.restore();
      }
    }
    const t = this.tgt;
    if (t) {
      const age = now - t.born;
      const k = clamp(age / t.life);
      const pop = easeOutCubic(clamp(age / 90));
      const r = t.r * pop;
      g.save();
      // outer timer ring
      g.strokeStyle = C.flare; g.lineWidth = 3 * unit; g.globalAlpha = 0.9;
      g.beginPath(); g.arc(t.x, t.y, r + 10 * unit, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - k)); g.stroke();
      // body
      g.globalAlpha = 1;
      g.fillStyle = C.flare;
      g.beginPath(); g.arc(t.x, t.y, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = C.ink;
      g.beginPath(); g.arc(t.x, t.y, r * 0.62, 0, Math.PI * 2); g.fill();
      g.fillStyle = C.volt;
      g.beginPath(); g.arc(t.x, t.y, r * 0.3, 0, Math.PI * 2); g.fill();
      // range tag
      text(g, `${String(this.i + 1).padStart(2, '0')}`, t.x + r + 14 * unit, t.y - r, { size: 15 * unit, family: '"JetBrains Mono", monospace', weight: 500, color: C.dim });
      g.restore();
    }
    // tally: hits and which target this is, kept apart so a timed-out target still visibly advances
    const mono = '"JetBrains Mono", monospace';
    text(g, 'HITS', w / 2 - 24 * unit, h - 70 * unit, { size: 26 * unit, weight: 700, color: C.chalk, alpha: 0.6, align: 'right', track: 3 });
    text(g, `${this.times.length}`, w / 2 - 12 * unit, h - 70 * unit, { size: 60 * unit, family: mono, color: C.chalk });
    text(g, `TARGET ${Math.min(this.i + 1, this.n)} / ${this.n}`, w / 2 + 70 * unit, h - 70 * unit, { size: 26 * unit, family: mono, weight: 500, color: C.chalk, alpha: 0.6 });
    if (this.streak >= 3) text(g, `STREAK ×${this.streak}`, w / 2, h - 130 * unit, { size: 34 * unit, weight: 800, color: C.volt, align: 'center', track: 4 });
  }
}

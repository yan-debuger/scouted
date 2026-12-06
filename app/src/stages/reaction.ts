import { C, text } from '../core/theme';
import type { Press } from '../core/input';
import type { ReactionResult } from '../scoring';
import type { Stage, StageCtx } from './types';

/**
 * REACTION — the whole screen is the button. Wait for ICE, click.
 * Trials 3–5 may throw a FLARE decoy first: clicking it costs points (discipline is a pro skill too).
 * Onset is the rAF timestamp of the first frame that draws the signal; the click uses event.timeStamp.
 */
type S = 'wait' | 'decoy' | 'signal' | 'show' | 'early';

export class Reaction implements Stage<ReactionResult> {
  readonly id = 'reaction' as const;
  done = false;
  private trials = 5;
  private i = 0;
  private s: S = 'wait';
  private t0 = 0; // state start
  private fireAt = 0;
  private decoyAt = -1;
  private onset = -1; // set on first drawn signal frame
  private times: number[] = [];
  private falseStarts = 0;
  private decoyHits = 0;
  private lastMs = 0;
  private retries = 0;

  constructor(private c: StageCtx) {}

  enter(now: number) { this.arm(now); }

  private arm(now: number) {
    const { rng, fast } = this.c;
    this.s = 'wait';
    this.t0 = now;
    this.onset = -1;
    const delay = fast ? rng.range(300, 600) : rng.range(1100, 2900);
    this.fireAt = now + delay;
    // Decoys only from trial 3 on, ~60% of the time: difficulty ramps.
    this.decoyAt = this.i >= 2 && rng.next() < 0.6 ? now + delay * rng.range(0.35, 0.65) : -1;
  }

  update(now: number) {
    if (this.s === 'wait') {
      if (this.decoyAt > 0 && now >= this.decoyAt) { this.s = 'decoy'; this.t0 = now; this.c.sfx.decoy(); }
      else if (now >= this.fireAt) { this.s = 'signal'; this.t0 = now; this.c.sfx.signal(); }
    } else if (this.s === 'decoy' && now - this.t0 > 380) {
      this.s = 'wait'; this.decoyAt = -1; this.t0 = now;
    } else if (this.s === 'signal' && now - this.t0 > 1500) {
      // Way too slow: record a capped time so the run keeps moving.
      this.record(1500, now);
    } else if (this.s === 'show' && now - this.t0 > (this.c.fast ? 150 : 750)) {
      this.i++;
      if (this.i >= this.trials) this.done = true; else this.arm(now);
    } else if (this.s === 'early' && now - this.t0 > (this.c.fast ? 150 : 900)) {
      this.arm(now);
    }
  }

  private record(ms: number, now: number) {
    this.times.push(ms);
    this.lastMs = ms;
    this.retries = 0;
    this.s = 'show'; this.t0 = now;
  }

  press(p: Press) {
    const { sfx, fx, w, h } = this.c;
    if (this.s === 'signal' && p.t - (this.onset > 0 ? this.onset : this.t0) < 100) {
      // Under 100 ms is anticipation, not reaction: treat it as a false start.
      this.falseStart(); return;
    }
    if (this.s === 'signal') {
      const onset = this.onset > 0 ? this.onset : this.t0;
      const ms = p.t - onset;
      this.record(ms, performance.now());
      const q = Math.max(0, Math.min(1, (400 - ms) / 240));
      sfx.hit(q);
      fx.hitFlash(0.5 + q * 0.5, C.ice);
      fx.burst(p.x, p.y, 30 + Math.round(q * 40), q > 0.6 ? C.volt : C.ice, 700);
      fx.kick(4 + q * 6);
      fx.ring(p.x, p.y, 40, q > 0.6 ? C.volt : C.ice);
    } else if (this.s === 'decoy') {
      this.decoyHits++;
      sfx.early();
      fx.kick(6);
      fx.float(w / 2, h / 2 + 90, 'DECOY  −8', C.flare);
      this.s = 'early'; this.t0 = performance.now();
    } else if (this.s === 'wait') {
      this.falseStart();
    }
  }

  private falseStart() {
    this.falseStarts++;
    this.c.sfx.early();
    this.c.fx.kick(6);
    this.retries++;
    // Bound the run: after 3 false starts in a trial, count it and move on.
    if (this.retries >= 3) { this.record(600, performance.now()); return; }
    this.s = 'early'; this.t0 = performance.now();
  }

  release() {}

  result(): ReactionResult { return { times: this.times, falseStarts: this.falseStarts, decoyHits: this.decoyHits }; }
  progress() { return this.i / this.trials; }
  probe() { return { state: this.s }; }

  draw(g: CanvasRenderingContext2D, now: number) {
    const { w, h, unit } = this.c;
    const cx = w / 2, cy = h / 2;
    if (this.s === 'signal') {
      if (this.onset < 0) this.onset = now; // first frame that actually paints the signal
      g.fillStyle = C.ice; g.fillRect(0, 0, w, h);
      text(g, 'CLICK', cx, cy + 50 * unit, { size: 210 * unit, weight: 800, color: C.ink, align: 'center', track: 6 });
      return;
    }
    if (this.s === 'decoy') {
      g.fillStyle = C.flare; g.fillRect(0, 0, w, h);
      text(g, 'HOLD', cx, cy + 50 * unit, { size: 210 * unit, weight: 800, color: C.ink, align: 'center', track: 6 });
      return;
    }
    // waiting room: a slowly tightening reticle so the eye has somewhere to rest
    const k = this.s === 'wait' ? Math.min(1, (now - this.t0) / 2000) : 1;
    g.save();
    g.strokeStyle = C.line; g.lineWidth = 2;
    const r = (160 - 60 * k) * unit;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = C.dim;
    for (let a = 0; a < 4; a++) {
      const ang = a * Math.PI / 2 + now / 2400;
      g.beginPath(); g.arc(cx, cy, r + 14 * unit, ang, ang + 0.5); g.stroke();
    }
    g.restore();
    if (this.s === 'wait') {
      text(g, 'WAIT FOR BLUE', cx, cy + 12 * unit, { size: 52 * unit, weight: 700, color: C.chalk, alpha: 0.7, align: 'center', track: 8 });
    } else if (this.s === 'early') {
      text(g, 'TOO EARLY', cx, cy + 20 * unit, { size: 84 * unit, weight: 800, color: C.flare, align: 'center', track: 4 });
    } else if (this.s === 'show') {
      const ms = Math.round(this.lastMs);
      text(g, `${ms}`, cx, cy + 34 * unit, { size: 130 * unit, weight: 600, family: '"JetBrains Mono", monospace', color: ms < 230 ? C.volt : C.chalk, align: 'center' });
      text(g, 'MS', cx, cy + 80 * unit, { size: 26 * unit, color: C.dim, align: 'center', track: 10 });
    }
    // trial pips
    for (let i = 0; i < this.trials; i++) {
      const x = cx + (i - (this.trials - 1) / 2) * 34 * unit;
      g.fillStyle = i < this.times.length ? C.ice : C.line;
      g.fillRect(x - 10 * unit, h - 90 * unit, 20 * unit, 6 * unit);
    }
  }
}

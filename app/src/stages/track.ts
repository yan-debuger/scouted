import { C, text } from '../core/theme';
import { clamp, lerp } from '../core/rng';
import type { Press } from '../core/input';
import type { TrackResult } from '../scoring';
import type { Stage, StageCtx } from './types';

/**
 * TRACK — hold the mouse button and keep the crosshair on a strafing target.
 * The target strafes left/right (like a player ADAD-ing) with direction changes that get faster,
 * plus a slow vertical drift. Score = share of the stage spent firing AND on target.
 * Sampled every frame with the freshest pointer position (pointerrawupdate).
 */
export class Track implements Stage<TrackResult> {
  readonly id = 'track' as const;
  done = false;
  private readonly dur: number;
  private start = 0;
  private x = 0; private y = 0;
  private vx = 0;
  private dir = 1;
  private nextFlip = 0;
  private onTarget = 0;
  private held = 0;
  private total = 0;
  private on = false;
  private sparkAcc = 0;
  private lockStreak = 0;

  constructor(private c: StageCtx) { this.dur = c.fast ? 3000 : 14000; }

  enter(now: number) {
    const { w, h } = this.c;
    this.start = now;
    this.x = w / 2; this.y = h / 2;
    this.dir = this.c.rng.next() < 0.5 ? -1 : 1;
    this.nextFlip = now + 900;
  }

  private radius(k: number) { return lerp(40, 22, k) * this.c.hit; }

  update(now: number, dt: number) {
    const { w, h, unit, rng, input, sfx, fx } = this.c;
    const el = now - this.start;
    const k = clamp(el / this.dur);
    if (el >= this.dur) { this.done = true; sfx.beam(false, 0); return; }
    const speed = lerp(280, 640, k) * unit;
    if (now >= this.nextFlip) {
      this.dir = -this.dir;
      this.nextFlip = now + rng.range(lerp(1000, 380, k), lerp(1500, 700, k));
    }
    // ease toward target velocity: strafes have a little acceleration, like a real player
    this.vx += (this.dir * speed - this.vx) * clamp(dt * 9);
    this.x += this.vx * dt;
    const r = this.radius(k);
    const mx = 120 * unit + r;
    if (this.x < mx) { this.x = mx; this.dir = 1; }
    if (this.x > w - mx) { this.x = w - mx; this.dir = -1; }
    this.y = h / 2 + Math.sin(el / 900) * h * 0.16 + Math.sin(el / 370) * h * 0.04 * k;

    const dms = dt * 1000;
    this.total += dms;
    // The hit area is a little larger than the drawn disc: the eye judges "on it" by the edge, and a tight edge feels unfair.
    const inside = input.x >= 0 && Math.hypot(input.x - this.x, input.y - this.y) <= r * 1.15;
    if (input.down) this.held += dms;
    this.on = input.down && inside;
    if (this.on) {
      this.onTarget += dms;
      this.lockStreak += dms;
      this.sparkAcc += dt;
      while (this.sparkAcc > 0.016) { this.sparkAcc -= 0.016; fx.spark(this.x, this.y, this.lockStreak > 1500 ? C.volt : C.ice); }
    } else this.lockStreak = 0;
    sfx.beam(input.down, this.on ? clamp(0.4 + this.lockStreak / 3000) : 0);
  }

  press(_p: Press) { this.c.sfx.unlock(); }
  release() {}

  result(): TrackResult { return { onTarget: this.onTarget, total: this.total, held: this.held }; }
  progress() { return clamp(this.total / this.dur); }
  probe() { return { state: this.on ? 'on' : 'off', x: this.x, y: this.y, r: this.radius(clamp(this.total / this.dur)) }; }

  draw(g: CanvasRenderingContext2D, now: number) {
    const { input, unit, w, h } = this.c;
    const k = clamp((now - this.start) / this.dur);
    const r = this.radius(k);
    g.save();
    // lane guide
    g.strokeStyle = C.line; g.lineWidth = 1; g.setLineDash([4 * unit, 10 * unit]);
    g.beginPath(); g.moveTo(0, this.y); g.lineTo(w, this.y); g.stroke();
    g.setLineDash([]);
    // beam
    if (input.down && input.x >= 0) {
      g.strokeStyle = this.on ? C.ice : C.dim;
      g.globalAlpha = this.on ? 0.9 : 0.35;
      g.lineWidth = (this.on ? 5 : 2) * unit;
      // beam from a muzzle at bottom-center, like a first-person weapon
      g.beginPath(); g.moveTo(w / 2 + 60 * unit, h + 10); g.lineTo(input.x, input.y); g.stroke();
      g.globalAlpha = 1;
    }
    // target: a strafing "player" capsule with a lock ring
    const lock = this.on;
    g.fillStyle = lock ? C.volt : C.flare;
    g.beginPath(); g.arc(this.x, this.y, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = C.ink;
    g.beginPath(); g.arc(this.x, this.y, r * 0.55, 0, Math.PI * 2); g.fill();
    g.strokeStyle = lock ? C.volt : C.flare; g.lineWidth = 2 * unit;
    const spin = now / 300;
    for (let i = 0; i < 3; i++) {
      const a = spin + i * Math.PI * 2 / 3;
      g.beginPath(); g.arc(this.x, this.y, r + 12 * unit, a, a + 1.2); g.stroke();
    }
    g.restore();
    // live meter
    const pct = this.total > 0 ? this.onTarget / this.total : 0;
    const bw = 360 * unit, bx = w / 2 - bw / 2, by = h - 84 * unit;
    g.fillStyle = C.ink3; g.fillRect(bx, by, bw, 12 * unit);
    g.fillStyle = C.ice; g.fillRect(bx, by, bw * pct, 12 * unit);
    text(g, `${Math.round(pct * 100)}% ON TARGET`, w / 2, by - 16 * unit, { size: 34 * unit, family: '"JetBrains Mono", monospace', weight: 600, color: C.chalk, align: 'center' });
    // Shown the whole drill whenever the button is not held, so a player who thinks they are holding sees at once that the game disagrees.
    if (!input.down) {
      text(g, 'HOLD CLICK ON TARGET', w / 2, h * 0.2, { size: Math.max(44 * unit, 20), color: this.total < 2500 ? C.chalk : C.flare, align: 'center', track: 6 * unit, alpha: 0.6 + 0.4 * Math.sin(now / 150) });
      text(g, 'NOT FIRING', w / 2, h * 0.2 + Math.max(36 * unit, 22), { size: Math.max(20 * unit, 13), family: '"JetBrains Mono", monospace', weight: 600, color: C.dim, align: 'center', track: 4 });
    }
  }
}

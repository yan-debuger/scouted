import { C, text } from '../core/theme';
import { clamp, lerp } from '../core/rng';
import type { Press } from '../core/input';
import type { TrackResult } from '../scoring';
import type { Stage, StageCtx } from './types';

/** True on the frame a held, established lock (≥ 300 ms) slips off the target, at most once per 400 ms. (Written by Junie.) */
export function lockBroke(wasOn: boolean, on: boolean, down: boolean, streakMs: number, sinceLastMs: number): boolean {
  return wasOn && !on && down && streakMs >= 300 && sinceLastMs >= 400;
}

/** 0 for the first two thirds of the drill, then rises to 1: the closing third strafes faster and jukes more often. */
export function lateRamp(k: number): number { return clamp((k - 2 / 3) * 3); }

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
  private lastLockBroke = -Infinity;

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
    const late = lateRamp(k);
    const speed = lerp(280, 640, k) * (1 + 0.6 * late) * unit;
    if (now >= this.nextFlip) {
      this.dir = -this.dir;
      this.nextFlip = now + rng.range(lerp(1000, 380, k), lerp(1500, 700, k)) * (1 - 0.55 * late);
    }
    // ease toward target velocity: strafes have a little acceleration, like a real player (snappier jukes late on)
    this.vx += (this.dir * speed - this.vx) * clamp(dt * (9 + 12 * late));
    this.x += this.vx * dt;
    const r = this.radius(k);
    const mx = 120 * unit + r;
    if (this.x < mx) { this.x = mx; this.dir = 1; }
    if (this.x > w - mx) { this.x = w - mx; this.dir = -1; }
    this.y = h / 2 + Math.sin(el / 900) * h * 0.16 + Math.sin(el / 370) * h * 0.04 * k + Math.sin(el / 190) * h * 0.07 * late;

    const dms = dt * 1000;
    const wasOn = this.on;
    const streakMs = this.lockStreak;
    this.total += dms;
    // The hit area is a little larger than the drawn disc: the eye judges "on it" by the edge, and a tight edge feels unfair.
    const inside = input.x >= 0 && Math.hypot(input.x - this.x, input.y - this.y) <= r * 1.15;
    // TRACKPAD MODE fires on its own: holding a click while moving is the hard part on a trackpad.
    const firing = this.c.trackpad || input.down;
    if (firing) this.held += dms;
    this.on = firing && inside;
    if (lockBroke(wasOn, this.on, firing, streakMs, now - this.lastLockBroke)) {
      fx.burst(this.x, this.y, 8, C.flare);
      sfx.slip();
      this.lastLockBroke = now;
    }
    if (this.on) {
      this.onTarget += dms;
      this.lockStreak += dms;
      this.sparkAcc += dt;
      while (this.sparkAcc > 0.016) { this.sparkAcc -= 0.016; fx.spark(this.x, this.y, this.lockStreak > 1500 ? C.volt : C.ice); }
    } else this.lockStreak = 0;
    sfx.beam(firing && input.x >= 0, this.on ? clamp(0.4 + this.lockStreak / 3000) : 0);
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
    // beam: a tapered energy tracer from a muzzle at bottom-center (first-person weapon), bright core when locked
    if ((input.down || this.c.trackpad) && input.x >= 0) {
      const mx = w / 2 + 60 * unit, my = h + 10;
      const dx = input.x - mx, dy = input.y - my, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const w0 = 26 * unit, w1 = (this.on ? 8 : 3) * unit;
      const flareBeam = now - this.lastLockBroke < 180;
      const flareAlpha = 0.2 + 0.8 * (Math.sin(now / 9) > 0 ? 1 : 0);
      const grad = g.createLinearGradient(mx, my, input.x, input.y);
      grad.addColorStop(0, flareBeam ? 'rgba(255,90,54,0.05)' : this.on ? 'rgba(95,212,255,0.05)' : 'rgba(93,107,124,0)');
      grad.addColorStop(1, flareBeam ? 'rgba(255,90,54,0.6)' : this.on ? 'rgba(95,212,255,0.6)' : 'rgba(93,107,124,0.35)');
      g.globalAlpha = flareBeam ? flareAlpha : 1;
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(mx + nx * w0, my + ny * w0); g.lineTo(input.x + nx * w1, input.y + ny * w1);
      g.lineTo(input.x - nx * w1, input.y - ny * w1); g.lineTo(mx - nx * w0, my - ny * w0); g.closePath(); g.fill();
      const flicker = 0.8 + 0.2 * Math.sin(now / 21);
      g.strokeStyle = flareBeam ? C.flare : this.on ? C.chalk : C.dim;
      g.globalAlpha = flareBeam ? flareAlpha : (this.on ? 0.95 : 0.45) * flicker;
      g.lineWidth = (this.on ? 2.5 : 1.5) * unit;
      g.beginPath(); g.moveTo(mx, my); g.lineTo(input.x, input.y); g.stroke();
      if (this.on) { // impact bloom where the tracer meets the target
        g.fillStyle = C.ice; g.globalAlpha = 0.35 * flicker;
        g.beginPath(); g.arc(input.x, input.y, 14 * unit * flicker, 0, Math.PI * 2); g.fill();
      }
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
    if (lock) { // lock-on brackets tighten while the lock holds
      const k2 = clamp(this.lockStreak / 1200);
      const br = r + (30 - 12 * k2) * unit, bl = 12 * unit;
      g.strokeStyle = C.volt; g.lineWidth = 3 * unit;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const cx = this.x + sx * br, cy = this.y + sy * br;
        g.beginPath(); g.moveTo(cx - sx * bl, cy); g.lineTo(cx, cy); g.lineTo(cx, cy - sy * bl); g.stroke();
      }
    }
    g.restore();
    // live meter
    const pct = this.total > 0 ? this.onTarget / this.total : 0;
    // top-center, under the HUD, so the tracer from the bottom never crosses it
    const bw = 360 * unit, bx = w / 2 - bw / 2, by = 150 * unit;
    g.fillStyle = C.ink3; g.fillRect(bx, by, bw, 12 * unit);
    g.fillStyle = C.ice; g.fillRect(bx, by, bw * pct, 12 * unit);
    text(g, `${Math.round(pct * 100)}% ON TARGET`, w / 2, by - 16 * unit, { size: 34 * unit, family: '"JetBrains Mono", monospace', weight: 600, color: C.chalk, align: 'center' });
    // Shown the whole drill whenever the button is not held, so a player who thinks they are holding sees at once that the game disagrees.
    if (this.c.trackpad) {
      if (this.total < 2500) text(g, 'TRACKPAD MODE · NO CLICK NEEDED', w / 2, h * 0.27, { size: Math.max(30 * unit, 16), color: C.chalk, align: 'center', track: 4 * unit });
    } else if (!input.down) {
      text(g, 'HOLD CLICK ON TARGET', w / 2, h * 0.27, { size: Math.max(44 * unit, 20), color: this.total < 2500 ? C.chalk : C.flare, align: 'center', track: 6 * unit, alpha: 0.6 + 0.4 * Math.sin(now / 150) });
      text(g, 'NOT FIRING', w / 2, h * 0.27 + Math.max(36 * unit, 22), { size: Math.max(20 * unit, 13), family: '"JetBrains Mono", monospace', weight: 600, color: C.dim, align: 'center', track: 4 });
    }
  }
}

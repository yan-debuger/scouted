import { C } from './theme';

/** Fixed-size particle pool + flash + shake. No per-frame allocation, safe for all-day booth runs. */
const MAX = 600;

export class Fx {
  private px = new Float32Array(MAX);
  private py = new Float32Array(MAX);
  private vx = new Float32Array(MAX);
  private vy = new Float32Array(MAX);
  private life = new Float32Array(MAX);
  private maxLife = new Float32Array(MAX);
  private size = new Float32Array(MAX);
  private col: string[] = new Array(MAX).fill(C.chalk);
  private head = 0;
  flash = 0;
  flashColor: string = C.chalk;
  shake = 0;
  private floats: { x: number; y: number; s: string; c: string; t: number }[] = [];
  private rings: { x: number; y: number; r0: number; c: string; t: number }[] = [];
  reducedMotion = false;

  burst(x: number, y: number, n: number, color: string, speed = 520, size = 3) {
    for (let i = 0; i < n; i++) {
      const k = this.head; this.head = (this.head + 1) % MAX;
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.25 + Math.random() * 0.75);
      this.px[k] = x; this.py[k] = y;
      this.vx[k] = Math.cos(a) * v; this.vy[k] = Math.sin(a) * v;
      this.maxLife[k] = this.life[k] = 0.25 + Math.random() * 0.35;
      this.size[k] = size * (0.5 + Math.random());
      this.col[k] = color;
    }
  }

  /** Short directional sparks, used for the tracking beam. */
  spark(x: number, y: number, color: string) {
    const k = this.head; this.head = (this.head + 1) % MAX;
    const a = Math.random() * Math.PI * 2;
    const v = 120 + Math.random() * 220;
    this.px[k] = x; this.py[k] = y; this.vx[k] = Math.cos(a) * v; this.vy[k] = Math.sin(a) * v;
    this.maxLife[k] = this.life[k] = 0.15 + Math.random() * 0.15;
    this.size[k] = 1.5 + Math.random() * 1.5; this.col[k] = color;
  }

  /** Expanding shockwave ring — reads well from the queue behind the player. */
  ring(x: number, y: number, r0: number, color: string) {
    if (this.rings.length > 12) this.rings.shift();
    this.rings.push({ x, y, r0, c: color, t: 0 });
  }

  hitFlash(strength: number, color: string = C.chalk) { this.flash = Math.max(this.flash, strength); this.flashColor = color; }
  kick(amount: number) { if (!this.reducedMotion) this.shake = Math.min(18, this.shake + amount); }
  float(x: number, y: number, s: string, c: string = C.chalk) {
    if (this.floats.length > 24) this.floats.shift();
    this.floats.push({ x, y, s, c, t: 0 });
  }

  update(dt: number) {
    for (let k = 0; k < MAX; k++) {
      if (this.life[k] <= 0) continue;
      this.life[k] -= dt;
      this.vx[k] *= 1 - 4 * dt; this.vy[k] *= 1 - 4 * dt;
      this.vy[k] += 300 * dt;
      this.px[k] += this.vx[k] * dt; this.py[k] += this.vy[k] * dt;
    }
    this.flash = Math.max(0, this.flash - dt * 6);
    this.shake = Math.max(0, this.shake - dt * 60);
    for (const f of this.floats) f.t += dt;
    for (const r of this.rings) r.t += dt;
    while (this.rings.length && this.rings[0].t > 0.35) this.rings.shift();
    while (this.floats.length && this.floats[0].t > 0.9) this.floats.shift();
  }

  shakeOffset(): [number, number] {
    if (this.shake <= 0.01) return [0, 0];
    return [(Math.random() * 2 - 1) * this.shake, (Math.random() * 2 - 1) * this.shake];
  }

  draw(g: CanvasRenderingContext2D) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < MAX; k++) {
      const l = this.life[k];
      if (l <= 0) continue;
      const a = l / this.maxLife[k];
      g.globalAlpha = a;
      g.fillStyle = this.col[k];
      const s = this.size[k] * (0.4 + a * 0.6);
      // streak along velocity for a sharper, less "confetti" look
      g.beginPath();
      g.moveTo(this.px[k], this.py[k]);
      g.lineTo(this.px[k] - this.vx[k] * 0.02, this.py[k] - this.vy[k] * 0.02);
      g.lineWidth = s; g.strokeStyle = this.col[k]; g.stroke();
    }
    g.restore();
    for (const r of this.rings) {
      const k = r.t / 0.35;
      g.save();
      g.globalAlpha = 1 - k;
      g.strokeStyle = r.c;
      g.lineWidth = 6 * (1 - k) + 1;
      g.beginPath(); g.arc(r.x, r.y, r.r0 + k * r.r0 * 2.2, 0, Math.PI * 2); g.stroke();
      g.restore();
    }
    for (const f of this.floats) {
      const a = 1 - f.t / 0.9;
      g.save();
      g.globalAlpha = a;
      g.font = '700 22px "JetBrains Mono", monospace';
      g.textAlign = 'center';
      g.fillStyle = f.c;
      g.fillText(f.s, f.x, f.y - 30 - f.t * 50);
      g.restore();
    }
  }

  drawFlash(g: CanvasRenderingContext2D, w: number, h: number) {
    if (this.flash <= 0) return;
    g.save();
    g.globalAlpha = Math.min(0.5, this.flash * 0.5);
    g.fillStyle = this.flashColor;
    g.fillRect(0, 0, w, h);
    g.restore();
  }

  clear() { this.life.fill(0); this.floats.length = 0; this.rings.length = 0; this.flash = 0; this.shake = 0; }
}

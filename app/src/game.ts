/**
 * Booth game loop and state machine:
 *   attract → intro(01) → stage → outro → intro(02) → … → results → (auto) attract
 * One rAF loop, one canvas. Results UI is a small DOM layer so buttons are real buttons.
 */
import { Sfx } from './core/audio';
import { Fx } from './core/fx';
import { Input, type Press } from './core/input';
import { Rng, clamp, easeOutCubic } from './core/rng';
import { C, cropMarks, EVENT, F, ruler, text } from './core/theme';
import { buildReport, drillScore, paceLine, type FlickResult, type ReactionResult, type Report, type TrackResult } from './scoring';
import { Leaderboard, dayKey, type Entry } from './leaderboard';
import { Reaction } from './stages/reaction';
import { Flick } from './stages/flick';
import { Track } from './stages/track';
import type { Stage, StageCtx } from './stages/types';
import { Results } from './ui/results';
import { pills } from './board';

type Phase = 'attract' | 'intro' | 'stage' | 'outro' | 'results';

const STAGES = [
  { key: 'reaction', title: 'REACTION', verb: 'Click the instant the screen turns blue', bpm: 112 },
  { key: 'flick', title: 'FLICK', verb: 'Snap to each target and click it', bpm: 126 },
  { key: 'track', title: 'TRACKING', verb: 'Hold click and stay on the strafing target', bpm: 138 }
] as const;

export interface GameOpts { seed?: number; fast: boolean; debug: boolean; muted: boolean; challenge?: { name: string; score: number } | null }

export class Game {
  private readonly g: CanvasRenderingContext2D;
  private w = 0; private h = 0; private dpr = 1; private unit = 1;
  private readonly input: Input;
  private readonly sfx = new Sfx();
  private readonly fx = new Fx();
  private readonly board = new Leaderboard();
  private phase: Phase = 'attract';
  private phaseT = 0;
  private si = 0;
  private stage: Stage<unknown> | null = null;
  private results: [ReactionResult?, FlickResult?, TrackResult?] = [];
  private report: Report | null = null;
  private entry: Entry | null = null;
  private last = 0;
  private readonly rng: Rng;
  private readonly ui: Results;
  private debug: boolean;
  private frames = 0; private fpsT = 0; private fps = 0; private rawHz = 0; private rawCount = 0;
  private frameMs = 0;
  private evtLag = 0; // smoothed: age of the freshest pointer sample when the frame starts
  private readonly demo = { x: 0, y: 0, tx: 0, ty: 0, t: 0, hitT: 0 };
  private opMsg = ''; private opMsgT = 0;
  private clearArmed = 0;
  private top: Entry[] = [];
  private runs = 0;
  private lastInput = 0;
  private hiddenAt = 0;
  private introBeat = 0;
  private topT = 0;
  private pace = { score: 0, line: '' }; // shown under DRILL COMPLETE

  constructor(private readonly cv: HTMLCanvasElement, uiRoot: HTMLElement, private readonly opts: GameOpts) {
    this.g = cv.getContext('2d', { alpha: false, desynchronized: true }) as CanvasRenderingContext2D;
    this.rng = new Rng(opts.seed ?? (Date.now() & 0xffffffff));
    this.debug = opts.debug;
    this.sfx.setMuted(opts.muted);
    this.fx.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.input = new Input(cv);
    this.input.onDown = (p) => this.press(p);
    this.input.onUp = (p) => this.stage?.release(p);
    this.input.onMove = () => { this.lastInput = performance.now(); };
    this.ui = new Results(uiRoot, this.board, {
      // An idle timeout means the player walked away: the next one starts with mouse settings.
      onNext: (idle) => { if (idle) this.setTrackpad(false); this.toAttract(); },
      onInteract: () => this.sfx.ui(),
      onStamp: () => { this.sfx.stamp(); this.fx.kick(5); }
    });
    this.board.onMsg = () => this.refreshTop();
    this.refreshTop();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (e) => this.key(e));
    // If the booth window loses visibility mid-run (operator alt-tabbed), the run is void: reset cleanly.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.sfx.beam(false, 0); this.sfx.setPulse(0); this.hiddenAt = performance.now(); }
      else if (this.hiddenAt && performance.now() - this.hiddenAt > 2000 && this.phase !== 'attract' && this.phase !== 'results') { this.toAttract(); this.op('RUN VOID — WINDOW WAS HIDDEN'); }
    });
    // Attract-screen tools (top right): sound and fullscreen, so a judge in a browser tab finds them without hotkeys.
    // In a small window the fullscreen button says why it matters.
    this.tools.className = 'tools';
    this.fsBtn.type = 'button'; this.fsBtn.className = 'btn tool';
    this.fsBtn.addEventListener('click', () => { this.sfx.unlock(); this.sfx.ui(); void document.documentElement.requestFullscreen?.(); });
    this.muteBtn.type = 'button'; this.muteBtn.className = 'btn tool';
    this.muteBtn.addEventListener('click', () => { this.sfx.unlock(); this.sfx.setMuted(!this.sfx.muted); this.sfx.ui(); this.updateFsHint(); });
    this.tpBtn.type = 'button'; this.tpBtn.className = 'btn tool';
    this.tpBtn.setAttribute('aria-pressed', 'false');
    this.tpBtn.addEventListener('click', () => { this.sfx.unlock(); this.setTrackpad(!this.trackpad); this.sfx.ui(); });
    this.tools.append(this.tpBtn, this.muteBtn, this.fsBtn);
    document.body.append(this.tools);
    document.addEventListener('fullscreenchange', () => this.updateFsHint());
    this.resize();
    this.demo.x = this.demo.tx = this.w * 0.75; this.demo.y = this.demo.ty = this.h * 0.4;
    requestAnimationFrame((t) => { this.last = t; this.loop(t); });
  }

  private readonly tools = document.createElement('div');
  private readonly fsBtn = document.createElement('button');
  private readonly muteBtn = document.createElement('button');
  private readonly tpBtn = document.createElement('button');
  /** TRACKPAD MODE (attract-screen switch, off by default): 25 % larger targets, tracking without holding the button. Runs are marked TP. */
  private trackpad = false;
  private setTrackpad(on: boolean) { this.trackpad = on; this.updateFsHint(); }
  /** Fullscreen, or a kiosk/maximized window that covers the whole screen. Anything else is marked W. */
  private fullView() { return !!document.fullscreenElement || (this.w >= screen.width - 1 && this.h >= screen.height - 1); }
  private updateFsHint() {
    this.tools.hidden = this.phase !== 'attract';
    const small = Math.min(this.w, this.h) < 600;
    this.fsBtn.hidden = !document.fullscreenEnabled || !!document.fullscreenElement;
    this.fsBtn.textContent = small ? 'SMALL WINDOW · GO FULLSCREEN' : 'FULLSCREEN';
    this.fsBtn.classList.toggle('hot', small);
    this.muteBtn.textContent = this.sfx.muted ? 'SOUND OFF' : 'SOUND ON';
    this.tpBtn.textContent = this.trackpad ? 'TRACKPAD MODE · ON' : 'TRACKPAD MODE · OFF';
    this.tpBtn.classList.toggle('hot', this.trackpad);
    this.tpBtn.setAttribute('aria-pressed', String(this.trackpad));
  }

  private refreshTop() { this.top = this.board.list().slice(0, 5); }

  private resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth; this.h = window.innerHeight;
    this.cv.width = Math.round(this.w * this.dpr); this.cv.height = Math.round(this.h * this.dpr);
    this.unit = Math.max(0.5, Math.min(this.w / 1600, this.h / 900));
    this.updateFsHint();
  }

  private ctx(): StageCtx {
    return { w: this.w, h: this.h, unit: this.unit, hit: Math.max(0.75, this.unit) * (this.trackpad ? 1.25 : 1), input: this.input, sfx: this.sfx, fx: this.fx, rng: this.rng, fast: this.opts.fast, trackpad: this.trackpad };
  }

  // ───────── flow ─────────
  private setPhase(p: Phase, now = performance.now()) { this.phase = p; this.phaseT = now; this.introBeat = 0; this.updateFsHint(); this.board.post({ type: 'live', stage: p === 'stage' ? STAGES[this.si].key : p }); }

  start() {
    this.lastInput = performance.now();
    this.sfx.unlock();
    this.sfx.go();
    this.results = [];
    this.report = null; this.entry = null;
    this.si = 0;
    this.fx.clear();
    this.ui.hide();
    this.setPhase('intro');
    this.sfx.setPulse(STAGES[0].bpm);
  }

  private beginStage(now: number) {
    const c = this.ctx();
    this.stage = this.si === 0 ? new Reaction(c) : this.si === 1 ? new Flick(c) : new Track(c);
    this.stage.enter(now);
    this.setPhase('stage', now);
  }

  private endStage(now: number) {
    const s = this.stage!;
    const res = s.result();
    this.results[this.si] = res as never;
    // pace marker: this drill's score against today's best on this machine's board
    const score = drillScore(s.id, res as never);
    const today = this.board.list().map((e) => (s.id === 'reaction' ? e.reaction : s.id === 'flick' ? e.flick : e.track));
    this.pace = { score, line: paceLine(score, today) };
    this.stage = null;
    this.sfx.beam(false, 0);
    this.sfx.stageClear();
    this.setPhase('outro', now);
  }

  private finish() {
    const [r, f, t] = this.results;
    this.report = buildReport(r!, f!, t!);
    const flags = [...(this.fullView() ? [] : ['W']), ...(this.trackpad ? ['TP'] : [])];
    this.entry = this.board.add(this.report, '', `${this.w}x${this.h}${document.fullscreenElement ? ' fs' : ''}`, flags);
    this.runs++;
    this.refreshTop();
    this.sfx.setPulse(0);
    this.sfx.reveal();
    this.setPhase('results');
    this.ui.show(this.report, this.entry, this.opts.fast ? 4000 : 45000, this.opts.challenge ?? null);
  }

  toAttract() {
    this.sfx.setPulse(0);
    this.sfx.beam(false, 0);
    this.stage = null;
    this.ui.hide();
    this.fx.clear();
    this.setPhase('attract');
    // Long-running booth hygiene: drop references so nothing from the last player lingers.
    this.results = []; this.report = null; this.entry = null;
  }

  private press(p: Press) {
    this.sfx.unlock();
    const now = performance.now();
    this.lastInput = now;
    if (this.phase === 'attract') {
      if (now - this.phaseT > 600) this.start();
      return;
    }
    if (this.phase === 'stage') this.stage?.press(p);
  }

  private key(e: KeyboardEvent) {
    const op = e.altKey && e.shiftKey;
    if (e.code === 'Escape' && this.phase !== 'attract') { this.toAttract(); this.op('RUN ABORTED'); return; }
    if (!op) {
      if (this.phase === 'attract' && (e.code === 'Space' || e.code === 'Enter') && performance.now() - this.phaseT > 600) this.start();
      return;
    }
    e.preventDefault();
    switch (e.code) {
      case 'KeyK': {
        const now = performance.now();
        if (now - this.clearArmed < 3000) { this.board.clearToday(); this.refreshTop(); this.op("TODAY'S BOARD CLEARED"); this.clearArmed = 0; }
        else { this.clearArmed = now; this.op('PRESS ALT+SHIFT+K AGAIN TO CLEAR TODAY'); }
        break;
      }
      case 'KeyB': window.open(`${location.pathname}?board=1`, 'scouted-board', 'popup'); this.op('BOARD WINDOW OPENED'); break;
      case 'KeyF': if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.(); break;
      case 'KeyM': this.sfx.setMuted(!this.sfx.muted); this.updateFsHint(); this.op(this.sfx.muted ? 'MUTED' : 'SOUND ON'); break;
      case 'KeyD': this.debug = !this.debug; break;
      case 'KeyH': this.op('ESC abort · ALT+SHIFT: K clear day · B board · F fullscreen · M mute · D debug', 6000); break;
    }
  }

  private op(s: string, ms = 2500) { this.opMsg = s; this.opMsgT = performance.now() + ms; }

  // ───────── loop ─────────
  private loop(now: number) {
    const t0 = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    if (this.input.lastMoveT > 0 && now - this.input.lastMoveT < 50) this.evtLag += ((now - this.input.lastMoveT) - this.evtLag) * 0.1;
    this.last = now;
    this.update(now, dt);
    this.draw(now);
    this.frameMs = performance.now() - t0;
    this.frames++;
    if (now - this.fpsT > 1000) {
      this.fps = this.frames * 1000 / (now - this.fpsT); this.frames = 0; this.fpsT = now;
      this.rawHz = this.input.rawEvents - this.rawCount; this.rawCount = this.input.rawEvents;
    }
    requestAnimationFrame((t) => this.loop(t));
  }

  private update(now: number, dt: number) {
    this.fx.update(dt);
    const el = now - this.phaseT;
    const fast = this.opts.fast;
    // Player walked away mid-run: hand the booth back instead of hanging on a half-finished run.
    if ((this.phase === 'stage' || this.phase === 'intro') && now - this.lastInput > (fast ? 60000 : 15000)) {
      this.setTrackpad(false); this.toAttract(); this.op('NO INPUT — RUN RESET'); return;
    }
    switch (this.phase) {
      case 'intro': {
        // three count-in ticks on the beat before each drill
        const beat = Math.floor(el / 500);
        if (!fast && beat > this.introBeat && beat <= 3) { this.introBeat = beat; this.sfx.tick(); }
        if (el > (fast ? 200 : 1700)) this.beginStage(now);
        break;
      }
      case 'stage': this.stage!.update(now, dt); if (this.stage!.done) this.endStage(now); break;
      case 'outro':
        if (el > (fast ? 150 : 1300)) {
          this.si++;
          if (this.si >= STAGES.length) this.finish();
          else { this.sfx.setPulse(STAGES[this.si].bpm); this.setPhase('intro', now); }
        }
        break;
      case 'results': this.ui.tick(now); break;
      case 'attract':
        this.updateDemo(now, dt);
        // pick up the midnight rollover (and any outside change) while idling
        if (now - this.topT > 5000) { this.topT = now; this.refreshTop(); }
        break;
    }
  }

  private updateDemo(now: number, dt: number) {
    const d = this.demo;
    d.t += dt;
    if (d.t > 0.9) {
      d.t = 0;
      d.tx = this.w * (0.52 + this.rng.next() * 0.4);
      d.ty = this.h * (0.18 + this.rng.next() * 0.5);
    }
    const k = easeOutCubic(clamp(d.t / 0.22));
    if (d.t < dt * 1.5) { d.x = d.x || this.w * 0.7; d.y = d.y || this.h * 0.4; }
    d.x += (d.tx - d.x) * k * 0.5;
    d.y += (d.ty - d.y) * k * 0.5;
    if (!this.top.length && d.t > 0.3 && d.hitT < now - 800) { d.hitT = now; this.fx.burst(d.tx, d.ty, 14, C.flare, 380, 2.5); }
  }

  // ───────── drawing ─────────
  private draw(now: number) {
    const g = this.g;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = C.ink; g.fillRect(0, 0, this.w, this.h);
    const [sx, sy] = this.fx.shakeOffset();
    g.save();
    g.translate(sx, sy);
    this.drawBackdrop(g, now);
    switch (this.phase) {
      case 'attract': this.drawAttract(g, now); break;
      case 'intro': this.drawIntro(g, now); break;
      case 'stage': this.stage!.draw(g, now); this.drawHud(g); break;
      case 'outro': this.drawOutro(g, now); this.drawHud(g); break;
      case 'results': this.drawResultsBg(g); break;
    }
    this.fx.draw(g);
    g.restore();
    this.fx.drawFlash(g, this.w, this.h);
    if (this.opMsg && now < this.opMsgT) {
      g.fillStyle = 'rgba(10,13,18,0.85)'; g.fillRect(0, this.h - 46, this.w, 46);
      text(g, this.opMsg, this.w / 2, this.h - 16, { size: 18, family: F.mono, weight: 600, color: C.volt, align: 'center' });
    }
    if (this.debug) this.drawDebug(g);
  }

  private drawBackdrop(g: CanvasRenderingContext2D, now: number) {
    const u = this.unit;
    g.save();
    g.strokeStyle = 'rgba(34,48,65,0.45)'; g.lineWidth = 1;
    const step = 64 * u;
    const off = (now / 80) % step;
    g.beginPath();
    for (let x = -off; x < this.w; x += step) { g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, this.h); }
    for (let y = 0; y < this.h; y += step) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(this.w, Math.round(y) + 0.5); }
    g.stroke();
    g.restore();
    ruler(g, 24, 24, this.w - 48, 8 * u * 2, C.line);
    cropMarks(g, 20, 20, this.w - 40, this.h - 40, 20 * u, C.dim);
  }

  private drawAttract(g: CanvasRenderingContext2D, now: number) {
    // Narrow windows: shrink the attract layout below the global floor so the title and copy fit the width.
    const u = Math.min(this.unit, this.w / 1000), w = this.w, h = this.h;
    const x = 90 * u;
    const tk = Math.min(1, u / 0.8); // letter-spacing shrinks with it on narrow windows only
    // demo crosshair + ghost target (only while there is no #1 card to show on the right)
    const d = this.demo;
    g.save();
    if (this.top.length) g.globalAlpha = 0;
    if (!this.top.length) g.globalAlpha = 0.85;
    g.fillStyle = C.flare;
    g.beginPath(); g.arc(d.tx, d.ty, 26 * u * (d.t < 0.3 ? 1 : Math.max(0, 1 - (d.t - 0.3) * 4)), 0, Math.PI * 2); g.fill();
    g.strokeStyle = C.ice; g.lineWidth = 2;
    const cx = d.x, cy = d.y, r = 16 * u;
    g.beginPath(); g.moveTo(cx - r * 1.6, cy); g.lineTo(cx - r * 0.5, cy); g.moveTo(cx + r * 0.5, cy); g.lineTo(cx + r * 1.6, cy);
    g.moveTo(cx, cy - r * 1.6); g.lineTo(cx, cy - r * 0.5); g.moveTo(cx, cy + r * 0.5); g.lineTo(cx, cy + r * 1.6); g.stroke();
    g.restore();

    text(g, `${EVENT.name || 'BOOTH COMBINE'} · REACTION · FLICK · TRACKING`, x, 150 * u, { size: 22 * u, weight: 700, color: C.ice, track: 6 * tk });
    text(g, 'SCOUTED', x - 8 * u, 330 * u, { size: 230 * u, weight: 800, color: C.chalk, track: 4 * tk });
    text(g, 'Sixty seconds. Three drills. Your own pro scouting card.', x, 400 * u, { size: 36 * u, weight: 500, color: C.chalk, alpha: 0.85 });
    const pulse = 0.55 + 0.45 * Math.sin(now / 260);
    // CTA: a breathing outline that expands off the button, so it reads as "live" from across the booth
    const ring = (now / 1400) % 1;
    g.strokeStyle = C.volt; g.lineWidth = 3 * u; g.globalAlpha = 0.6 * (1 - ring);
    g.strokeRect(x - ring * 22 * u, 470 * u - ring * 22 * u, 520 * u + ring * 44 * u, 84 * u + ring * 44 * u);
    g.globalAlpha = 1;
    g.fillStyle = C.volt;
    g.fillRect(x, 470 * u, 520 * u, 84 * u);
    text(g, 'CLICK ANYWHERE TO START', x + 260 * u, 526 * u, { size: 38 * u, weight: 800, color: C.ink, align: 'center', track: 3 * tk, alpha: 0.7 + 0.3 * pulse });
    if (this.opts.challenge) { // opened from a friend's challenge link
      const c = this.opts.challenge;
      text(g, `CHALLENGE · BEAT ${c.name ? c.name + "'S " : ''}${c.score}`, x, 446 * u, { size: 30 * u, weight: 800, color: C.flare, track: 4 * tk });
    }
    text(g, this.trackpad ? 'Trackpad mode · no click needed for tracking' : 'Mouse only · no tutorial needed', x, 600 * u, { size: 22 * u, family: F.mono, weight: 400, color: C.dim });

    // today's board
    const bx = x, by = h - 250 * u;
    text(g, `TODAY'S TOP PROSPECTS · ${dayKey()}`, bx, by, { size: 22 * u, weight: 700, color: C.dim, track: 4 * tk });
    if (!this.top.length) text(g, 'No prospects yet — be the first on the board.', bx, by + 48 * u, { size: 30 * u, weight: 600, color: C.chalk });
    this.top.forEach((e, i) => {
      const yy = by + (44 + i * 36) * u;
      text(g, `${i + 1}`, bx, yy, { size: 26 * u, family: F.mono, weight: 700, color: i === 0 ? C.volt : C.dim });
      const nw = text(g, e.name || '---', bx + 44 * u, yy, { size: 28 * u, weight: 800, color: C.chalk, track: 3 * tk });
      if (e.flags?.length) pills(g, e.flags, bx + 44 * u + nw + 8 * u, yy, 20 * u, u);
      text(g, e.role, bx + 140 * u, yy, { size: 24 * u, weight: 600, color: C.dim, track: 2 * tk });
      text(g, String(e.overall), bx + 520 * u, yy, { size: 28 * u, family: F.mono, weight: 700, color: i === 0 ? C.volt : C.chalk, align: 'right' });
    });
    if (this.top.length) this.drawTopPanel(g, this.top[0], now);
    if (EVENT.presentedBy) text(g, `Presented by ${EVENT.presentedBy}`, w - 60 * u, h - 80 * u, { size: 22 * u, weight: 600, color: C.chalk, align: 'right', alpha: 0.85 });
    text(g, 'Independent fan project · inspired by competitive FPS', w - 60 * u, h - 52 * u, { size: 16 * u, family: F.mono, weight: 400, color: C.dim, align: 'right' });
  }

  /** Mini paper card for today's #1 — the thing people in the queue want to beat. */
  private drawTopPanel(g: CanvasRenderingContext2D, e: Entry, now: number) {
    const u = this.unit;
    const pw = 400 * u, ph = 500 * u;
    const px = this.w - pw - 110 * u, py = this.h * 0.5 - ph / 2 - 20 * u;
    if (px < 760 * u) return; // not enough room on narrow screens
    g.save();
    g.translate(px + pw / 2, py + ph / 2);
    g.rotate(0.035 + Math.sin(now / 1800) * 0.006);
    g.translate(-pw / 2, -ph / 2);
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(14 * u, 18 * u, pw, ph);
    g.fillStyle = C.paper; g.fillRect(0, 0, pw, ph);
    g.fillStyle = C.paperInk; g.fillRect(0, 0, pw, 58 * u);
    text(g, "TODAY'S #1 PROSPECT", 22 * u, 38 * u, { size: 22 * u, weight: 800, color: C.paper, track: 4 });
    text(g, e.name || '---', 22 * u, 150 * u, { size: 96 * u, weight: 800, color: C.paperInk, track: 6 });
    text(g, e.role, 24 * u, 196 * u, { size: (e.role.length > 8 ? 28 : 34) * u, weight: 800, color: C.paperInk, track: 1 });
    g.fillStyle = C.paperInk; g.fillRect(pw - 150 * u, 72 * u, 128 * u, 100 * u);
    text(g, String(e.overall), pw - 86 * u, 150 * u, { size: 78 * u, family: F.mono, weight: 700, color: C.volt, align: 'center' });
    const rows: [string, number, string][] = [
      ['REACTION', e.reaction, e.reactionMs ? `${e.reactionMs} ms` : '—'],
      ['FLICK', e.flick, `${e.flickMs} ms`],
      ['TRACKING', e.track, `${Math.round(e.trackPct * 100)}%`]
    ];
    rows.forEach(([k, v, d], i) => {
      const y = 262 * u + i * 72 * u;
      text(g, k, 22 * u, y, { size: 24 * u, weight: 800, color: C.paperInk, track: 2 });
      text(g, d, pw - 22 * u, y, { size: 22 * u, family: F.mono, weight: 600, color: C.paperInk, align: 'right' });
      g.fillStyle = '#d8d2c4'; g.fillRect(22 * u, y + 14 * u, pw - 44 * u, 12 * u);
      g.fillStyle = C.paperInk; g.fillRect(22 * u, y + 14 * u, (pw - 44 * u) * v / 100, 12 * u);
    });
    text(g, 'BEAT THIS SCORE', pw / 2, ph - 28 * u, { size: 30 * u, weight: 800, color: C.flare, align: 'center', track: 6 });
    g.restore();
  }

  private drawIntro(g: CanvasRenderingContext2D, now: number) {
    const u = this.unit, w = this.w, h = this.h;
    const s = STAGES[this.si];
    const el = now - this.phaseT;
    const k = easeOutCubic(clamp(el / 350));
    const x = w / 2 - 560 * u + (1 - k) * -80 * u;
    g.save(); g.globalAlpha = k;
    text(g, `DRILL ${String(this.si + 1).padStart(2, '0')} / 03`, x, h / 2 - 150 * u, { size: 28 * u, family: F.mono, weight: 600, color: C.ice });
    text(g, s.title, x - 6 * u, h / 2 + 30 * u, { size: 220 * u, weight: 800, color: C.chalk, track: 6 });
    const verb = this.trackpad && s.key === 'track' ? 'Stay on the strafing target. No click needed' : s.verb;
    text(g, verb, x, h / 2 + 100 * u, { size: 40 * u, weight: 500, color: C.chalk, alpha: 0.85 });
    g.restore();
    // countdown bar
    const p = clamp(el / 1700);
    g.fillStyle = C.ink3; g.fillRect(x, h / 2 + 140 * u, 1120 * u, 6 * u);
    g.fillStyle = C.volt; g.fillRect(x, h / 2 + 140 * u, 1120 * u * p, 6 * u);
  }

  private drawOutro(g: CanvasRenderingContext2D, now: number) {
    const u = this.unit;
    const k = easeOutCubic(clamp((now - this.phaseT) / 250));
    text(g, 'DRILL COMPLETE', this.w / 2, this.h / 2 - 20 * u, { size: 90 * u * (0.9 + 0.1 * k), weight: 800, color: C.volt, align: 'center', track: 6, alpha: k });
    if (this.pace.line) {
      const k2 = easeOutCubic(clamp((now - this.phaseT - 150) / 250));
      text(g, `${STAGES[this.si].title} ${this.pace.score}`, this.w / 2, this.h / 2 + 56 * u, { size: 52 * u, family: F.mono, weight: 700, color: C.chalk, align: 'center', alpha: k2 });
      text(g, this.pace.line, this.w / 2, this.h / 2 + 108 * u, { size: 30 * u, weight: 800, color: this.pace.line.startsWith('TODAY') ? C.dim : C.ice, align: 'center', track: 5, alpha: k2 });
    }
  }

  private drawHud(g: CanvasRenderingContext2D) {
    const u = this.unit;
    const y = 64 * u;
    const ink = this.phase === 'stage' && this.stage?.bright?.() ? C.ink : C.chalk;
    text(g, 'SCOUTED', 60 * u, y, { size: 30 * u, weight: 800, color: ink, track: 4 });
    const segW = 220 * u, gap = 10 * u, x0 = this.w - 60 * u - segW * 3 - gap * 2;
    STAGES.forEach((s, i) => {
      const x = x0 + i * (segW + gap);
      const p = i < this.si ? 1 : i > this.si ? 0 : this.phase === 'outro' ? 1 : (this.stage?.progress() ?? 0);
      g.fillStyle = C.ink3; g.fillRect(x, y - 8 * u, segW, 8 * u);
      g.fillStyle = i === this.si ? C.volt : C.ice; g.fillRect(x, y - 8 * u, segW * p, 8 * u);
      // Readable from the queue (~2 m): big condensed caps, inactive drills still legible.
      text(g, `${String(i + 1).padStart(2, '0')} ${s.title}`, x, y - 20 * u, { size: 26 * u, weight: 700, color: ink, alpha: i === this.si ? 1 : 0.55, track: 2 });
    });
  }

  private drawResultsBg(g: CanvasRenderingContext2D) {
    g.fillStyle = 'rgba(10,13,18,0.6)'; g.fillRect(0, 0, this.w, this.h);
  }

  private drawDebug(g: CanvasRenderingContext2D) {
    const lines = [
      `fps ${this.fps.toFixed(0)}  frame ${this.frameMs.toFixed(2)}ms  dpr ${this.dpr}`,
      `input ${this.input.hasRaw ? 'pointerrawupdate' : 'pointermove+coalesced'} ${this.rawHz} Hz  sample age @frame ${this.evtLag.toFixed(1)}ms`,
      `phase ${this.phase}  runs ${this.runs}  heap ${((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1e6 | 0}MB`
    ];
    g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(10, 10, 460, 74);
    lines.forEach((l, i) => text(g, l, 20, 32 + i * 20, { size: 14, family: F.mono, weight: 500, color: C.volt }));
  }

  // ───────── test hooks ─────────
  hooks() {
    return {
      phase: () => this.phase,
      stage: () => (this.phase === 'stage' ? STAGES[this.si].key : null),
      probe: () => this.stage?.probe() ?? null,
      report: () => this.report,
      entry: () => this.entry,
      cardLink: () => this.ui.link(),
      trackpad: (on: boolean) => this.setTrackpad(on),
      start: () => this.start()
    };
  }
}

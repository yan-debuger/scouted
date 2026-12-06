/**
 * All sound is synthesized with Web Audio — no sample files, works offline, tiny.
 * A lookahead scheduler drives a light pulse track whose tempo rises stage by stage.
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private comp!: DynamicsCompressorNode;
  private noiseBuf!: AudioBuffer;
  private beamOsc: OscillatorNode | null = null;
  private beamGain: GainNode | null = null;
  private beamFilter: BiquadFilterNode | null = null;
  private pulseTimer = 0;
  private nextBeat = 0;
  private beat = 0;
  bpm = 0;
  muted = false;

  /** Must be called from a user gesture (first click). Safe to call repeatedly. */
  unlock() {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor({ latencyHint: 'interactive' });
      this.comp = this.ctx.createDynamicsCompressor();
      this.comp.threshold.value = -14; this.comp.ratio.value = 4;
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 0.5;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.02);
  }

  private get t() { return this.ctx ? this.ctx.currentTime : 0; }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, when = 0) {
    if (!this.ctx) return;
    const t0 = this.t + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  private noise(dur: number, vol: number, freq: number, q = 1, type: BiquadFilterType = 'bandpass', when = 0) {
    if (!this.ctx) return;
    const t0 = this.t + when;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t0, Math.random() * 0.3); s.stop(t0 + dur + 0.02);
  }

  ui() { this.tone(1400, 0.05, 'square', 0.06); }
  tick() { this.tone(900, 0.04, 'triangle', 0.12); }
  go() { this.tone(660, 0.12, 'square', 0.12); this.tone(1320, 0.18, 'triangle', 0.1, undefined, 0.03); }
  signal() { this.tone(520, 0.09, 'sawtooth', 0.12, 1560); }
  decoy() { this.tone(300, 0.08, 'square', 0.05, 240); }
  /** Hit: pitch rises with quality (0..1) so great shots literally sound better. */
  /** streak: consecutive hits including this one; each step raises the pitch a semitone (capped), from 3 on a bright chime rides on top. */
  hit(q = 0.5, streak = 1) {
    const base = (620 + q * 520) * Math.pow(2, Math.min(Math.max(streak - 1, 0), 9) / 12);
    if (streak >= 3) this.tone(base * 2, 0.12, 'triangle', 0.07, undefined, 0.03);
    this.tone(base, 0.09, 'square', 0.13, base * 1.9);
    this.noise(0.07, 0.25, 3200 + q * 2000, 0.8);
    this.tone(110, 0.12, 'sine', 0.35, 50);
  }
  miss() { this.tone(180, 0.12, 'sawtooth', 0.08, 90); this.noise(0.06, 0.08, 600, 2); }
  slip() { this.tone(280, 0.09, 'triangle', 0.035, 130); }
  early() { this.tone(140, 0.25, 'square', 0.12, 120); this.tone(147, 0.25, 'square', 0.1, 125); }
  stageClear() { [0, 0.07, 0.14].forEach((w, i) => this.tone(660 * Math.pow(1.26, i), 0.16, 'triangle', 0.12, undefined, w)); }
  reveal() {
    [0, 0.09, 0.18, 0.27].forEach((w, i) => this.tone(392 * Math.pow(1.335, i), 0.35, 'triangle', 0.1, undefined, w));
    this.noise(0.6, 0.12, 6000, 0.6, 'highpass', 0.27);
  }
  stamp() { this.tone(90, 0.2, 'sine', 0.5, 40); this.noise(0.12, 0.3, 1800, 0.7); }

  /** Continuous "beam" for the tracking stage. level 0..1 = how well you're on target. */
  beam(active: boolean, level: number) {
    if (!this.ctx) return;
    if (active && !this.beamOsc) {
      this.beamOsc = this.ctx.createOscillator();
      this.beamOsc.type = 'sawtooth';
      this.beamFilter = this.ctx.createBiquadFilter();
      this.beamFilter.type = 'lowpass'; this.beamFilter.Q.value = 6;
      this.beamGain = this.ctx.createGain();
      this.beamGain.gain.value = 0;
      this.beamOsc.connect(this.beamFilter).connect(this.beamGain).connect(this.master);
      this.beamOsc.start();
    }
    if (!this.beamOsc || !this.beamGain || !this.beamFilter) return;
    const t = this.t;
    this.beamOsc.frequency.setTargetAtTime(active ? 110 + level * 110 : 80, t, 0.03);
    this.beamFilter.frequency.setTargetAtTime(active ? 400 + level * 2600 : 200, t, 0.03);
    this.beamGain.gain.setTargetAtTime(active ? 0.03 + level * 0.07 : 0, t, 0.03);
    if (!active) {
      const o = this.beamOsc; this.beamOsc = null;
      setTimeout(() => { try { o.stop(); o.disconnect(); } catch { /* ignore */ } }, 200);
    }
  }

  /** Background pulse. bpm=0 stops. Scheduled with lookahead so it never drifts with frame rate. */
  setPulse(bpm: number) {
    this.bpm = bpm;
    if (!this.ctx) return;
    if (bpm > 0 && !this.pulseTimer) {
      this.nextBeat = this.t + 0.05; this.beat = 0;
      this.pulseTimer = window.setInterval(() => this.schedule(), 25);
    } else if (bpm === 0 && this.pulseTimer) {
      clearInterval(this.pulseTimer); this.pulseTimer = 0;
    }
  }

  private schedule() {
    if (!this.ctx || this.bpm <= 0) return;
    const spb = 60 / this.bpm / 2; // eighth notes
    // After throttling or a long pause, skip missed beats instead of firing them all at once.
    if (this.nextBeat < this.t) this.nextBeat = this.t + 0.02;
    while (this.nextBeat < this.t + 0.12) {
      const when = this.nextBeat - this.t;
      const b = this.beat % 8;
      if (b === 0 || b === 4) this.tone(70, 0.16, 'sine', 0.32, 38, when); // kick
      if (b % 2 === 1) this.noise(0.03, 0.05, 9000, 1, 'highpass', when); // hat
      if (b === 4) this.noise(0.09, 0.07, 1500, 0.9, 'bandpass', when); // snare-ish
      this.nextBeat += spb; this.beat++;
    }
  }
}

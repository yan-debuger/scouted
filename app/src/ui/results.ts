/**
 * Results screen (DOM layer over the canvas): the scout card, 3-letter arcade sign-off,
 * PNG export, optional QR, and an idle countdown that hands the booth back to attract mode.
 */
import { CARD_H, CARD_W, drawCard, encodeCard, type CardMeta } from '../card';
import type { Entry, Leaderboard } from '../leaderboard';
import { dayKey } from '../leaderboard';
import type { Report } from '../scoring';

const LIVE_URL = 'https://yan-debuger.github.io/scouted/';
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const BLOCKED = new Set(['ASS', 'FUK', 'FUC', 'FCK', 'CUM', 'SEX', 'KKK', 'NIG', 'FAG', 'DIK', 'TIT', 'COK', 'NAZ', 'SHT', 'PIS', 'POO', 'WTF']);

/**
 * Where the QR link points. A phone can reach this page only if it is served over https from a public host,
 * so a local build (npm run preview, a file server, a booth PC on localhost) points at the deployed build instead.
 * ?qr=live forces the deployed build (demo recordings).
 */
export function cardBase(loc: { protocol: string; hostname: string; origin: string; pathname: string }, forceLive = false): string {
  const local = /^(localhost|127\.|\[?::1\]?$|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(loc.hostname) || loc.hostname.endsWith('.local');
  return forceLive || loc.protocol !== 'https:' || local ? LIVE_URL : loc.origin + loc.pathname;
}

export interface ResultsHooks { onNext: (idle?: boolean) => void; onInteract: () => void; onStamp: () => void }

export class Results {
  private readonly root: HTMLElement;
  private readonly card: HTMLCanvasElement;
  private readonly slots: HTMLButtonElement[] = [];
  private letters = [-1, -1, -1];
  private active = 0;
  private report: Report | null = null;
  private entry: Entry | null = null;
  private deadline = 0;
  private idleMs = 45000;
  private readonly timerEl: HTMLElement;
  private readonly rankEl: HTMLElement;
  private revealStart = 0;
  private revealDone = false;
  private serial = 0;

  constructor(parent: HTMLElement, private readonly board: Leaderboard, private readonly hooks: ResultsHooks) {
    this.root = document.createElement('div');
    this.root.className = 'results';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="results-card"><canvas width="${CARD_W}" height="${CARD_H}" aria-label="Your scout card"></canvas></div>
      <aside class="results-side">
        <p class="eyebrow">SIGN YOUR CARD <span>optional · 3 letters</span></p>
        <div class="initials" role="group" aria-label="Initials"></div>
        <p class="hint">Click a letter or scroll to change it</p>
        <p class="rank" data-rank></p>
        <div class="actions">
          <button class="btn primary" data-act="save">SAVE CARD · PNG</button>
          <button class="btn" data-act="next">NEXT PLAYER</button>
        </div>
        <p class="timer" data-timer></p>
      </aside>`;
    parent.appendChild(this.root);
    this.card = this.root.querySelector('canvas')!;
    this.timerEl = this.root.querySelector('[data-timer]')!;
    this.rankEl = this.root.querySelector('[data-rank]')!;
    const box = this.root.querySelector('.initials')!;
    for (let i = 0; i < 3; i++) {
      const wrap = document.createElement('div');
      wrap.className = 'slot';
      const up = document.createElement('button'); up.className = 'arrow'; up.textContent = '▲'; up.setAttribute('aria-label', `Letter ${i + 1} up`);
      const b = document.createElement('button'); b.className = 'letter'; b.textContent = '_'; b.setAttribute('aria-label', `Letter ${i + 1}`);
      const dn = document.createElement('button'); dn.className = 'arrow'; dn.textContent = '▼'; dn.setAttribute('aria-label', `Letter ${i + 1} down`);
      up.onclick = () => this.bump(i, -1);
      dn.onclick = () => this.bump(i, 1);
      b.onclick = () => this.bump(i, 1);
      b.onwheel = (e) => { e.preventDefault(); this.bump(i, Math.sign(e.deltaY) || 1); };
      wrap.append(up, b, dn);
      box.appendChild(wrap);
      this.slots.push(b);
    }
    this.root.querySelector('[data-act="save"]')!.addEventListener('click', () => { this.touch(); this.save(); });
    this.root.querySelector('[data-act="next"]')!.addEventListener('click', () => this.hooks.onNext());
    this.root.addEventListener('pointerdown', () => this.touch());
    window.addEventListener('keydown', (e) => {
      if (this.root.hidden) return;
      if (/^Key[A-Z]$|^Digit[0-9]$/.test(e.code) && !e.altKey && !e.ctrlKey && !e.metaKey) {
        const ch = e.code.slice(-1);
        this.letters[this.active] = LETTERS.indexOf(ch);
        this.active = Math.min(2, this.active + 1);
        this.commit();
      } else if (e.code === 'Backspace') {
        if (this.letters[this.active] < 0 && this.active > 0) this.active--;
        this.letters[this.active] = -1; this.commit();
      } else if (e.code === 'Enter') {
        // swallow it so the attract screen doesn't also see Enter and start a run for nobody
        e.preventDefault(); e.stopImmediatePropagation();
        this.hooks.onNext();
      }
    });
  }

  private touch() { this.deadline = performance.now() + this.idleMs; }

  private bump(i: number, d: number) {
    this.hooks.onInteract();
    this.touch();
    const cur = this.letters[i] < 0 ? (d > 0 ? -1 : 0) : this.letters[i];
    this.letters[i] = (cur + d + LETTERS.length) % LETTERS.length;
    this.active = i;
    this.commit();
  }

  private name(): string {
    if (this.letters.some((l) => l < 0)) {
      // partial names are fine; pad with '-' only for display
      return this.letters.map((l) => (l < 0 ? '' : LETTERS[l])).join('');
    }
    const s = this.letters.map((l) => LETTERS[l]).join('');
    return BLOCKED.has(s) ? '' : s;
  }

  private commit() {
    this.touch();
    this.slots.forEach((b, i) => { b.textContent = this.letters[i] < 0 ? '_' : LETTERS[this.letters[i]]; b.classList.toggle('on', i === this.active); });
    if (this.entry) this.board.rename(this.entry.id, this.name(), this.entry.day);
    this.render(1);
  }

  private readonly liveQr = new URLSearchParams(location.search).get('qr') === 'live';

  /** Link that re-renders this card on a phone (used for the QR code). */
  link(): string {
    if (!this.report) return '';
    const day = this.entry?.day ?? dayKey();
    const list = this.board.list(day);
    const rank = this.entry ? this.board.rank(this.entry.id, day) : 0;
    return `${cardBase(location, this.liveQr)}#c=${encodeCard(this.report, { name: this.name(), rank, players: list.length, date: day, serial: this.serial, flags: this.entry?.flags ?? [] })}`;
  }

  private meta(): CardMeta {
    const day = this.entry?.day ?? dayKey();
    const list = this.board.list(day);
    const rank = this.entry ? this.board.rank(this.entry.id, day) : 0;
    // The QR is always shown, Wi-Fi or not: the card lives in the link, and the player's phone opens it on its own data.
    return { name: this.name(), rank, players: list.length, date: day, serial: this.serial, qrUrl: this.link(), flags: this.entry?.flags ?? [] };
  }

  private render(reveal: number) {
    if (!this.report) return;
    const m = this.meta();
    drawCard(this.card, this.report, m, reveal);
    const c = this.challenge, who = c ? (c.name ? `${c.name}'s ${c.score}` : `${c.score}`) : '';
    const vs = c ? (this.report.overall > c.score ? ` · you beat ${who}` : ` · ${who} still stands`) : '';
    this.rankEl.textContent = m.rank ? `#${m.rank} of ${m.players} today` : '';
    if (vs) { const s = document.createElement('span'); s.className = 'vs'; s.textContent = vs.slice(3); this.rankEl.append(s); }
  }

  private challenge: { name: string; score: number } | null = null;

  show(r: Report, e: Entry, idleMs: number, challenge: { name: string; score: number } | null = null) {
    this.report = r; this.entry = e; this.idleMs = idleMs; this.challenge = challenge;
    this.letters = [-1, -1, -1]; this.active = 0;
    this.serial = this.board.list(e.day).length;
    this.slots.forEach((b, i) => { b.textContent = '_'; b.classList.toggle('on', i === 0); });
    this.root.hidden = false;
    this.revealStart = performance.now(); this.revealDone = false;
    this.touch();
    this.render(0);
  }

  hide() { this.root.hidden = true; this.report = null; this.entry = null; }

  tick(now: number) {
    if (this.root.hidden) return;
    if (!this.revealDone) {
      const k = Math.min(1, (now - this.revealStart) / 1200);
      this.render(1 - Math.pow(1 - k, 3));
      if (k >= 1) { this.revealDone = true; this.hooks.onStamp(); }
    }
    const left = Math.max(0, Math.ceil((this.deadline - now) / 1000));
    this.timerEl.textContent = `Next player in ${left}s`;
    if (now >= this.deadline) this.hooks.onNext(true);
  }

  save() {
    if (!this.report) return;
    this.revealDone = true; this.render(1); // never export a half-animated card
    const n = this.name() || 'player';
    this.card.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `scouted-${n.toLowerCase()}-${this.report?.overall ?? 0}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
  }
}

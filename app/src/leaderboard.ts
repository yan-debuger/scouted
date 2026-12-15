/**
 * Offline daily leaderboard.
 * Storage: localStorage key per local calendar day → a new board every day automatically.
 * Sync: BroadcastChannel between the game window and the ?board=1 window (same browser profile),
 * with the `storage` event as a fallback. No network involved at any point.
 */
import type { Report, Role } from './scoring';

export interface Entry {
  id: string;
  name: string; // 3 letters, or '' if skipped
  overall: number;
  reaction: number; flick: number; track: number;
  reactionMs: number; flickMs: number; flickAcc: number; trackPct: number;
  trackHeld?: number; // share of the tracking drill the button was held: tells a missed hold from a missed aim
  flags?: string[]; // 'W' windowed (not fullscreen), 'TP' trackpad mode: marks only, ranked like any other run
  view?: string; // window size and ' fs' if fullscreen: scores from small windows are not comparable (docs/playtest-sim.md)
  role: Role;
  tier: string;
  ts: number;
  day: string; // board the entry belongs to (stays correct across midnight)
}

export type BoardMsg = { type: 'entry'; entry: Entry } | { type: 'rename'; id: string; name: string } | { type: 'clear'; day: string } | { type: 'live'; stage: string };

const PREFIX = 'scouted.board.';
const KEEP = 200;
const CHANNEL = 'scouted-booth';

export function dayKey(d = new Date()): string {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function safeGet(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }
function safeSet(key: string, v: string): boolean { try { localStorage.setItem(key, v); return true; } catch { return false; } }

export class Leaderboard {
  private chan: BroadcastChannel | null = null;
  private unsaved = new Map<string, Entry[]>();
  onMsg: (m: BoardMsg) => void = () => {};

  constructor() {
    try {
      this.chan = new BroadcastChannel(CHANNEL);
      this.chan.onmessage = (e) => this.onMsg(e.data as BoardMsg);
    } catch { this.chan = null; }
    window.addEventListener('storage', (e) => {
      if (e.key && e.key.startsWith(PREFIX)) this.onMsg({ type: 'clear', day: '__refresh__' });
    });
  }

  list(day = dayKey()): Entry[] {
    // A successful write is shared. Only a failed write needs a local override.
    const m = this.unsaved.get(day);
    if (m) return m;
    const raw = safeGet(PREFIX + day);
    if (raw) {
      try { const v = JSON.parse(raw) as Entry[]; if (Array.isArray(v)) return v; } catch { /* corrupt: start fresh */ }
    }
    return [];
  }

  private save(day: string, list: Entry[]) {
    list.sort((a, b) => b.overall - a.overall || a.ts - b.ts);
    if (list.length > KEEP) list.length = KEEP;
    const json = JSON.stringify(list);
    let saved = safeSet(PREFIX + day, json);
    if (!saved) {
      this.prune(3);
      saved = safeSet(PREFIX + day, json);
    }
    if (saved) this.unsaved.delete(day);
    else this.unsaved.set(day, list);
    this.prune();
  }

  /** Keep only the last 14 days so storage never fills up on a long event. */
  private prune(keepDays = 14) {
    try {
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(PREFIX)) keys.push(k); }
      keys.sort();
      while (keys.length > keepDays) localStorage.removeItem(keys.shift()!);
    } catch { /* ignore */ }
  }

  add(r: Report, name = '', view?: string, flags: string[] = []): Entry {
    const e: Entry = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name, overall: r.overall, reaction: r.reaction, flick: r.flick, track: r.track,
      reactionMs: r.reactionMs, flickMs: r.flickMs, flickAcc: r.flickAcc, trackPct: r.trackPct, trackHeld: Math.round(r.trackHeld * 100) / 100,
      role: r.role, tier: r.tier, ts: Date.now(), day: dayKey(), ...(view ? { view } : {}), ...(flags.length ? { flags } : {})
    };
    const day = e.day;
    const list = this.list(day);
    list.push(e);
    this.save(day, list);
    this.post({ type: 'entry', entry: e });
    return e;
  }

  rename(id: string, name: string, day = dayKey()) {
    const list = this.list(day);
    const e = list.find((x) => x.id === id);
    if (!e) return;
    e.name = name;
    this.save(day, list);
    this.post({ type: 'rename', id, name });
  }

  rank(id: string, day = dayKey()): number {
    const i = this.list(day).findIndex((x) => x.id === id);
    return i < 0 ? 0 : i + 1;
  }

  clearToday() {
    const day = dayKey();
    try {
      localStorage.removeItem(PREFIX + day);
      this.unsaved.delete(day);
    } catch { this.unsaved.set(day, []); }
    this.post({ type: 'clear', day });
  }

  post(m: BoardMsg) { try { this.chan?.postMessage(m); } catch { /* ignore */ } }
}

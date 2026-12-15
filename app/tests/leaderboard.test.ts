import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dayKey, Leaderboard, type Entry } from '../src/leaderboard';
import type { Report } from '../src/scoring';

const PREFIX = 'scouted.board.';

const report = (overall: number): Report => ({
  reactionMs: 200,
  reactionBest: 180,
  falseStarts: 0,
  decoyHits: 0,
  flickMs: 400,
  flickAcc: 1,
  flickPrecision: 1,
  trackPct: 0.8,
  trackHeld: 0.7,
  reaction: overall,
  flick: overall,
  track: overall,
  overall,
  role: 'FLEX',
  roleLine: 'Balanced',
  tier: 'Test'
});

describe('offline daily leaderboard', () => {
  let storageData: Map<string, string>;
  let storageWriteThrows: boolean;
  let localStorageMock: {
    readonly length: number;
    getItem: ReturnType<typeof vi.fn>;
    setItem: ReturnType<typeof vi.fn>;
    removeItem: ReturnType<typeof vi.fn>;
    key: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 17, 12));
    storageData = new Map();
    storageWriteThrows = false;
    localStorageMock = {
      get length() { return storageData.size; },
      getItem: vi.fn((key: string) => storageData.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => {
        if (storageWriteThrows) throw new Error('storage full');
        storageData.set(key, value);
      }),
      removeItem: vi.fn((key: string) => storageData.delete(key)),
      key: vi.fn((index: number) => Array.from(storageData.keys())[index] ?? null)
    };

    class TestBroadcastChannel {
      onmessage: ((event: MessageEvent) => void) | null = null;
      postMessage = vi.fn();
      close = vi.fn();
      constructor(_name: string) {}
    }

    vi.stubGlobal('localStorage', localStorageMock);
    vi.stubGlobal('window', { addEventListener: vi.fn() });
    vi.stubGlobal('BroadcastChannel', TestBroadcastChannel);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('formats a local calendar date as YYYY-MM-DD', () => {
    expect(dayKey(new Date(2025, 0, 2, 23, 59, 59))).toBe('2025-01-02');
  });

  it('stores entries under today, sorts by overall score and ranks entries from one', () => {
    const leaderboard = new Leaderboard();
    const lower = leaderboard.add(report(70), 'LOW');
    vi.setSystemTime(new Date(2026, 0, 17, 12, 0, 1));
    const firstTie = leaderboard.add(report(90), 'ONE');
    vi.setSystemTime(new Date(2026, 0, 17, 12, 0, 2));
    const secondTie = leaderboard.add(report(90), 'TWO');
    const today = '2026-01-17';

    expect(lower.day).toBe(today);
    expect(JSON.parse(storageData.get(PREFIX + today)!)).toEqual([firstTie, secondTie, lower]);
    expect(leaderboard.list(today).map((entry) => entry.id)).toEqual([firstTie.id, secondTie.id, lower.id]);
    expect(leaderboard.rank(firstTie.id, today)).toBe(1);
    expect(leaderboard.rank(secondTie.id, today)).toBe(2);
    expect(leaderboard.rank(lower.id, today)).toBe(3);
    expect(leaderboard.rank('unknown', today)).toBe(0);
  });

  it('renames an entry only on the requested day', () => {
    const leaderboard = new Leaderboard();
    const id = 'shared-entry';
    const previousDay = '2026-01-16';
    const today = '2026-01-17';
    const entryFor = (day: string, name: string): Entry => ({
      id, name, overall: 80, reaction: 80, flick: 80, track: 80,
      reactionMs: 200, flickMs: 400, flickAcc: 1, trackPct: 0.8,
      role: 'FLEX', tier: 'Test', ts: 1, day
    });
    storageData.set(PREFIX + previousDay, JSON.stringify([entryFor(previousDay, 'OLD')]));
    storageData.set(PREFIX + today, JSON.stringify([entryFor(today, 'TOD')]));

    leaderboard.rename(id, 'NEW', previousDay);

    expect(leaderboard.list(previousDay)[0].name).toBe('NEW');
    expect(leaderboard.list(today)[0].name).toBe('TOD');
  });

  it('keeps only the most recent 14 days of stored boards', () => {
    for (let day = 1; day <= 16; day++) {
      const date = `2026-01-${String(day).padStart(2, '0')}`;
      storageData.set(PREFIX + date, '[]');
    }

    new Leaderboard().add(report(50));

    const retainedDates = Array.from({ length: 14 }, (_, index) => `2026-01-${String(index + 4).padStart(2, '0')}`);
    expect(Array.from(storageData.keys()).sort()).toEqual(retainedDates.map((date) => PREFIX + date));
  });

  it('keeps added entries available in memory when localStorage writes throw', () => {
    storageWriteThrows = true;
    const leaderboard = new Leaderboard();

    const added = leaderboard.add(report(75), 'MEM');

    expect(leaderboard.list()).toEqual([added]);
    expect(leaderboard.rank(added.id)).toBe(1);
  });

  it('keeps both scores when two windows take turns adding and renaming', () => {
    const first = new Leaderboard();
    const second = new Leaderboard();
    const a = first.add(report(70), 'AAA');
    const b = second.add(report(90), 'BBB');
    first.rename(a.id, 'NEW');
    expect(second.list().map(e => e.name)).toEqual(['BBB', 'NEW']);
    expect(first.rank(b.id)).toBe(1);
    expect(new Leaderboard().list().map(e => e.name)).toEqual(['BBB', 'NEW']);
  });

  it('does not restore a board cleared from another window', () => {
    const first = new Leaderboard();
    first.add(report(90), 'OLD');
    new Leaderboard().clearToday();
    first.add(report(70), 'NEW');
    expect(new Leaderboard().list().map(e => e.name)).toEqual(['NEW']);
  });

  it('returns to shared storage after a failed write is recovered', () => {
    const first = new Leaderboard();
    storageWriteThrows = true;
    first.add(report(70), 'MEM');
    storageWriteThrows = false;
    first.add(report(90), 'NEW');
    new Leaderboard().add(report(80), 'EXT');
    expect(first.list().map(e => e.name)).toEqual(['NEW', 'EXT', 'MEM']);
  });

  it('clears today’s board', () => {
    const leaderboard = new Leaderboard();
    const added = leaderboard.add(report(75), 'CLR');
    const today = '2026-01-17';

    leaderboard.clearToday();

    expect(leaderboard.list(today)).toEqual([]);
    expect(storageData.has(PREFIX + today)).toBe(false);
    expect(leaderboard.rank(added.id, today)).toBe(0);
  });
});
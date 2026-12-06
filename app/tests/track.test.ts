// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { lockBroke } from '../src/stages/track';

describe('lockBroke', () => {
  it('returns true when a held, established lock breaks after the cooldown', () => {
    expect(lockBroke(true, false, true, 300, 400)).toBe(true);
  });

  it('returns false when the player was not previously on target', () => {
    expect(lockBroke(false, false, true, 500, 500)).toBe(false);
  });

  it('returns false while the player remains on target', () => {
    expect(lockBroke(true, true, true, 500, 500)).toBe(false);
  });

  it('returns false when the button is no longer held', () => {
    expect(lockBroke(true, false, false, 500, 500)).toBe(false);
  });

  it('returns false before the lock has lasted 300 ms', () => {
    expect(lockBroke(true, false, true, 299, 500)).toBe(false);
  });

  it('returns false before 400 ms have elapsed since the previous effect', () => {
    expect(lockBroke(true, false, true, 500, 399)).toBe(false);
  });
});

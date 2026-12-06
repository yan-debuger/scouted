import type { Sfx } from '../core/audio';
import type { Fx } from '../core/fx';
import type { Input, Press } from '../core/input';
import type { Rng } from '../core/rng';

export interface StageCtx {
  w: number; h: number; // CSS pixels
  unit: number; // scale factor: min(w/1600, h/900), floor 0.5
  hit: number; // scale for target sizes: never below 0.75, so small windows stay playable
  input: Input;
  sfx: Sfx;
  fx: Fx;
  rng: Rng;
  fast: boolean; // test mode: shorter waits
  trackpad: boolean; // TRACKPAD MODE: targets 25 % larger (via hit), tracking fires without holding the button
}

export interface Stage<R> {
  readonly id: 'reaction' | 'flick' | 'track';
  done: boolean;
  enter(now: number): void;
  update(now: number, dt: number): void;
  draw(g: CanvasRenderingContext2D, now: number): void;
  press(p: Press): void;
  release(p: Press): void;
  result(): R;
  /** Progress 0..1 for the HUD. */
  progress(): number;
  /** Test/debug hook: current target, if any. */
  probe(): { state: string; x?: number; y?: number; r?: number };
  /** Optional: true while the stage fills the screen with a bright color (HUD draws in dark ink). */
  bright?(): boolean;
}

Add "lock broken" feedback to the tracking drill in `src/stages/track.ts`. Today, when a player who was locked on slips off the strafing target, nothing happens except the beam dimming; the moment should be felt.

What to build:
1. A pure, exported helper in `src/stages/track.ts`:
   `export function lockBroke(wasOn: boolean, on: boolean, down: boolean, streakMs: number, sinceLastMs: number): boolean`
   It returns true only when the player was on target (`wasOn`), is no longer on target (`!on`), is still holding the button (`down`), had been locked for at least 300 ms (`streakMs >= 300`), and the previous "lock broken" effect was at least 400 ms ago (`sinceLastMs >= 400`).
2. In `Track.update()`, call it every frame (use the lock streak from before it is reset) and, when it returns true:
   - emit a small burst of 8 particles in `C.flare` at the target position with `this.c.fx.burst(...)` (look at how `src/stages/flick.ts` calls it);
   - play a new short sound `slip()` that you add to the `Sfx` class in `src/core/audio.ts`: a quick downward pitch, clearly quieter than `miss()` (reuse the private `tone()` helper);
   - remember the time, so that for the next 180 ms `draw()` renders the tracer beam in `C.flare` with a fast alpha stutter instead of its normal colour.
3. Unit tests for `lockBroke()` in a new file `tests/track.test.ts` (Vitest, Node environment): at least the true case and each condition that makes it false.

Rules:
- Do not change scoring, timing, target movement or any file other than `src/stages/track.ts`, `src/core/audio.ts` and the new `tests/track.test.ts`.
- No new dependencies, no network, stay inside this directory.
- Before finishing, run `npx tsc --noEmit -p .` and `npx vitest run`; both must pass.
- Finish with a short summary of what you changed.

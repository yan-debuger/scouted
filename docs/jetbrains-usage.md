# JetBrains tools used in SCOUTED

This file records where JetBrains tools were actually used, with the evidence kept in this repository. It is updated as the project goes. Nothing here is aspirational: if a tool is listed, the output it produced is in the repo.

## WebStorm 2026.3 — headless code inspections

**What:** WebStorm's command-line inspector (`WebStorm.app/Contents/bin/inspect.sh`) runs the full IDE inspection suite on `app/` without opening the UI. We wrapped it in `scripts/webstorm-inspect.sh`, which archives a Markdown summary of every run in `docs/jetbrains-runs/<timestamp>-<label>/SUMMARY.md`.

**When and what it found (2026-12-06):**

The first run (`20261206-0705-baseline`) flagged, among others:

| Finding | File | What we did |
|---|---|---|
| Deprecated `escape()` / `unescape()` | `src/card.ts` (QR card payload) | Replaced with `TextEncoder`/`TextDecoder` + base64url; added unit tests incl. non-ASCII round-trip (`tests/card.test.ts`) |
| Duplicated code | `src/core/fx.ts` (particle spawn) | Extracted a single `emit()` used by `burst()` and `spark()` |
| Field can be `readonly` (several) | `game.ts`, `results.ts`, `track.ts`, `fx.ts` | Made them `readonly` |
| Unused methods `tick()`, `stamp()` | `src/core/audio.ts` | Wired them in: count-in ticks before each drill, a stamp sound when the tier stamp lands on the card |
| Unused helpers `int`, `pick`, `easeInOut` | `src/core/rng.ts` | Removed |
| Redundant local variable | `src/ui/results.ts` | Inlined |
| British spellings, missing `lang` | comments, icon script | Fixed |

Fixes are in commit `808980d`. The follow-up run (`20261206-0706-after-fixes`) shows what remains: CSS selectors that WebStorm cannot see being used (the classes are added from TypeScript at runtime) and icon paths that live in Vite's `public/` folder. Both are false positives, so we left them.

**How to reproduce:** `scripts/webstorm-inspect.sh <label>` (WebStorm installed and closed; set `WEBSTORM_APP` if it is not in /Applications).

## Junie (JetBrains coding agent) — unit tests for the leaderboard

**What:** Junie CLI 26.11.4, signed in with a JetBrains account on the free Junie Lite tier, run non-interactively (`junie --task ...`) with a step limit, in a throwaway git worktree so it could not touch the real checkout.

**Task (2026-12-06):** write Vitest unit tests for `src/leaderboard.ts`, the offline daily leaderboard, without changing any source file. The exact task text, command, full log, JSON output with token usage, the diff and our review are archived in [`docs/junie-runs/20261206-0840-leaderboard-tests/`](junie-runs/20261206-0840-leaderboard-tests/).

**Result:** Junie added `app/tests/leaderboard.test.ts` with six tests: day keys, sort order and ranks, renaming on one day only, 14-day pruning, the in-memory fallback when browser storage is full, and clearing today's board. It ran the suite once to check (all green), changed nothing else, and reported no bugs. We reviewed the file and merged it unchanged. 19 LLM calls, reported cost $0.00.

**How to reproduce:** `scripts/junie.sh --max-steps=40 --task="$(cat docs/junie-runs/20261206-0840-leaderboard-tests/TASK.md)"` from `app/` (set `JUNIE` if `junie` is not on your PATH).

## Other AI tools (for transparency)

Most of the code was written with Claude Code (Anthropic) as the main coding agent, with tests (Vitest, Playwright) as the check on every change. JetBrains tools were used as described above. See `docs/ai-workflow-story.md` for the full workflow.

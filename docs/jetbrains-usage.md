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

Fixes are in commit `09b0373`. The follow-up run (`20261206-0706-after-fixes`) shows what remains: CSS selectors that WebStorm cannot see being used (the classes are added from TypeScript at runtime) and icon paths that live in Vite's `public/` folder. Both are false positives, so we left them.

**Third run (`20261206-1018-after-design-review`)**, after a round of design fixes: 28 findings. We fixed the real ones: British spellings in new comments and a drill-playing sequence duplicated across two end-to-end tests (now one `playDrills()` helper in `e2e/play.ts`). The rest are the same kinds of false positives as before (CSS classes set from TypeScript, test hooks only called from Playwright, public-folder icons) plus one intentional duplicate: the in-page bot carries its own copy of the seeded RNG because it is serialized into the page.

**How to reproduce:** `scripts/webstorm-inspect.sh <label>` (WebStorm installed and closed; set `WEBSTORM_APP` if it is not in /Applications).

## Junie (JetBrains coding agent) — leaderboard tests and a tracking-drill feature

**What:** Junie CLI 26.11.4, signed in with a JetBrains account on the free Junie Lite tier, run non-interactively (`junie --task ...`) with a step limit, in a throwaway git worktree so it could not touch the real checkout.

**Task (2026-12-06):** write Vitest unit tests for `src/leaderboard.ts`, the offline daily leaderboard, without changing any source file. The exact task text, command, full log, JSON output with token usage, the diff and our review are archived in [`docs/junie-runs/20261206-0840-leaderboard-tests/`](junie-runs/20261206-0840-leaderboard-tests/).

**Result:** Junie added `app/tests/leaderboard.test.ts` with six tests: day keys, sort order and ranks, renaming on one day only, 14-day pruning, the in-memory fallback when browser storage is full, and clearing today's board. It ran the suite once to check (all green), changed nothing else, and reported no bugs. We reviewed the file and merged it unchanged. 19 LLM calls, reported cost $0.00.

**Second task (2026-12-06): a game-feel feature.** An outside review of the demo said the tracking drill gives no feedback when you drift off the target. We gave Junie a scoped spec: a pure `lockBroke()` helper, a particle burst, a quiet "slip" sound and a short flare-coloured stutter on the tracer when a held lock breaks, plus unit tests, without touching scoring or movement. It changed exactly the three allowed files, ran the type check and the full suite (25 tests pass), and we merged it after review with two cosmetic touches. 30 LLM calls, reported cost $0.00. Everything is archived in [`docs/junie-runs/20261206-1015-track-lock-feedback/`](junie-runs/20261206-1015-track-lock-feedback/).

**How to reproduce:** the current code already contains what Junie wrote, so start from the commit just before each run. From the repo root:

```bash
repo="$PWD"
git worktree add --detach ../scouted-junie 5c219f8
cd ../scouted-junie/app && npm ci
"$repo/scripts/junie.sh" --max-steps=40 --task="$(cat "$repo/docs/junie-runs/20261206-0840-leaderboard-tests/TASK.md")"
```

For the second task, use commit `f897833`, `--max-steps=50` and the `TASK.md` in `20261206-1015-track-lock-feedback`. Set `JUNIE` if `junie` is not on your PATH. The output flags we used are in each `REVIEW.md`. Expect the same kind of change, not the same lines.

## Other AI tools (for transparency)

Most of the code was written by the coding agent of Yan's Debugger Crew, my multi-agent AI team, with tests (Vitest, Playwright) as the check on every change. JetBrains tools were used as described above. See `docs/ai-workflow-story.md` for the full workflow.

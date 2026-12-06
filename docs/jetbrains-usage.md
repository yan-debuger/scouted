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

## Junie (JetBrains coding agent) — planned, not yet used

Junie CLI 26.11.4 is installed and scriptable (`junie --task "..."`). It needs a JetBrains account sign-in before it can run, which has not happened yet. Once it is signed in we plan to use it for focused, reviewable tasks (code review of a module, extra unit tests) and to archive each run's command and output under `docs/junie-runs/`. This section will be updated with what it actually did, or removed if it is not used.

## Other AI tools (for transparency)

Most of the code was written with Claude Code (Anthropic) as the main coding agent, with tests (Vitest, Playwright) as the check on every change. JetBrains tools were used as described above. See `docs/ai-workflow-story.md` for the full workflow.

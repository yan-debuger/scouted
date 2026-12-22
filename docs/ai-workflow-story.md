# What WebStorm and Junie did on SCOUTED

SCOUTED is a 60-second, mouse-only aim trainer for esports booths that keeps working with the network off. It runs at https://yan-debuger.github.io/scouted/ and the code is at https://github.com/yan-debuger/scouted. It was built by Yan's Debugger Crew, my multi-agent AI team, and two JetBrains tools had clear roles in it. WebStorm's headless inspector was our independent check on the code, across three passes. Junie took two scoped tasks, a test suite and a gameplay feature, and we merged both. Raw logs, diffs and summaries for every run live under `docs/jetbrains-runs/` and `docs/junie-runs/`.

## WebStorm: an independent check with its own rules

All of our WebStorm use went through `inspect.sh`, which runs the IDE's full inspection suite without opening a window. We ran WebStorm 2026.3 with the Project Default profile. `scripts/webstorm-inspect.sh` wraps it, keeps the raw JSON and writes a one-page `SUMMARY.md` per pass. Our code was written and tested by an AI agent, so we wanted a check that doesn't share its blind spots.

The first pass (`20261206-0705-baseline`) reported 39 findings. These were worth fixing:

- `escape()` and `unescape()`, both deprecated, inside the encoder that packs a scouting card into its QR link. We switched to `TextEncoder`/`TextDecoder` with base64url and added unit tests, including one where a non-ASCII name survives the trip from QR link back to card.
- Two sound methods, `tick()` and `stamp()`, written but never called. We wired them in, so players now hear a count-in tick before each drill and a stamp when their tier lands on the card.
- Duplicated particle code in `src/core/fx.ts`. It is now one `emit()` shared by `burst()` and `spark()`.
- Three unused helpers in `src/core/rng.ts` (removed) and several fields that could be `readonly`.

Those fixes are commit `09b0373`. The third pass came after a round of design changes and found 28 issues. Two kinds were real. New comments had British spellings (the grammar checks expect American English), and the same drill-playing sequence had been copied into two Playwright tests; it is now one `playDrills()` helper in `e2e/play.ts`. One duplicate stayed on purpose: the in-page test bot carries its own copy of the seeded random number generator, because the bot is serialized into the page.

On a Vite + TypeScript repo we hit two rough edges. `inspect.sh` won't run while WebStorm is open, so the inspection became a separate command-line step. And every pass flags code that is fine: CSS classes that TypeScript adds at runtime show up as unused selectors, and icon paths in Vite's `public/` folder show up as missing files. They made up most of the 34 findings in the pass right after the fixes. We left them in each `SUMMARY.md` and explained them in `docs/jetbrains-usage.md`, so the archived reports stay unfiltered.

## Junie: two scoped tasks, both merged

We ran Junie CLI 26.11.4, signed in with a JetBrains account on the free Junie Lite tier. Each run folder holds the task text, the console log, JSON output with token usage, the diff and our review.

**Task 1: a test suite for the offline leaderboard** (`docs/junie-runs/20261206-0840-leaderboard-tests/`). The task listed six behaviors to cover, said not to change anything in `src/`, and said to describe any bug it found instead of fixing it. Junie read our two existing test files first and followed their patterns. It wrote six tests in a new `tests/leaderboard.test.ts`, stubbing `localStorage`, `window` and `BroadcastChannel` and faking the clock. Then it ran `npx vitest run` once: 19 tests passed across the repo, 6 of them new. It reported no bugs, in 19 model calls at a reported cost of $0.00. One of the new tests covers full browser storage, where an earlier code review had caught the leaderboard dropping entries (fixed in `2066b9a`).

**Task 2: a gameplay feature** (`docs/junie-runs/20261206-1015-track-lock-feedback/`). A review of our demo said the tracking drill gives no feedback when you slip off the target. We turned that into a tight spec: a pure helper `lockBroke()` with exact thresholds (locked for at least 300 ms, at least 400 ms since the last effect), a burst of 8 particles, a new `slip()` sound quieter than `miss()`, a 180 ms flare-colored stutter on the tracer, and unit tests. Only three files were allowed to change.

The log shows Junie wrote `tests/track.test.ts`, with six tests, before it touched the game code. Then it changed `track.ts` and `audio.ts`, ran the type check and the full suite (25 tests passing across the repo, the 6 new ones included), and ran `git diff` to look over its own work. As the spec asked, it read the previous lock state and streak before they were overwritten, which our review called the subtle part. It used 30 model calls, again $0.00.

We used the same method both times. Each task was one scoped job with a list of the files Junie could touch and the exact commands that had to pass before it stopped; the test task also said what to do if it found a bug. In non-interactive mode Junie runs shell commands without asking, so it worked in a throwaway git worktree with a step cap (40 steps, then 50). We read each diff before merging. Task 1 went in unchanged (`d03f4db`). Task 2 needed only a doc comment and a final newline (`50fc4c7`).

## Who did what

- **Planning agent:** picked the concept, wrote the spec and the handoff file, and reviewed each milestone.
- **Coding agent:** wrote most of the code, tests and docs, ran WebStorm and Junie, and reviewed Junie's diffs before merging.
- **Review agent**, running on a different model: reviewed the demo video and the visuals, and suggested the tracking feedback that became Junie's second task. A separate agent with no prior context reviewed the code and found eight bugs (`2066b9a`).
- **Yan (human lead):** signed in to GitHub, Devpost and the JetBrains account Junie runs on, made the final calls, and is responsible for this submission.

The demo video was recorded by a script while a bot played, and our play-testing numbers come from simulated players (details in `docs/playtest-sim.md`).

## Where it ended up

- 37 unit tests, 12 of them written by Junie (6 per task).
- 5 end-to-end tests in the default Playwright suite, including the full booth loop and offline play, plus opt-in specs for layouts, playtests, screenshots and recording.
- Three WebStorm inspection passes and two Junie runs, each archived with its raw output.

To repeat an inspection, run `scripts/webstorm-inspect.sh <label>` with WebStorm installed and closed. The exact command for each Junie run is in its `REVIEW.md`.

Write unit tests for `src/leaderboard.ts` (the offline daily leaderboard) in a new file `tests/leaderboard.test.ts`, using Vitest (already installed; config in `vitest.config.ts`, environment is Node).

Cover at least:
1. `dayKey()` formats a local date as YYYY-MM-DD.
2. `add()` stores entries under the day key, sorted by overall score (ties: earlier first), and `rank()` returns 1-based positions (0 for unknown ids).
3. `rename()` changes the name of an entry on the given day only.
4. Only the most recent 14 days of boards are kept in storage.
5. When `localStorage.setItem` throws (storage full), `add()` still keeps the entry in memory so `list()` and `rank()` see it.
6. `clearToday()` empties today's board.

Rules:
- Do not change anything in `src/`. If you think you found a bug in `src/leaderboard.ts`, describe it in your final answer instead of fixing it.
- Stub `localStorage`, `window` and `BroadcastChannel` inside the test file (e.g. with `vi.stubGlobal`); do not add dependencies or install anything; no network.
- Stay inside this directory. Run `npx vitest run` to check that all tests pass before you finish.
- Finish with a short summary: what you tested, anything that looked wrong.

# Junie run: leaderboard unit tests (2026-12-06 08:40)

**Command** (non-interactive, in a throwaway git worktree of this repo, so nothing it did could touch the real checkout):

```bash
junie --skip-update-check --max-steps=40 --share-anonymous-statistics=false --log-prompt-usage \
      --output-format=json --json-output-file=output.json --task="$(cat TASK.md)"
```

- **Model:** Junie Lite (`junie-lite/<model>`), 19 LLM calls, reported cost $0.00 (free tier). Usage is in `output.json`. We masked the underlying model ID as `<model>` here and in that file.
- **Shell commands it ran:** one, `npx vitest run` (see `run.log`).
- **Files it changed:** one new file, `app/tests/leaderboard.test.ts` (`changes.diff`). No source changes, as instructed.

## Review (by the main coding agent)

- All six requested behaviours are covered: day keys, sorting with ties broken by time, 1-based rank and 0 for unknown ids, rename on one day only, 14-day pruning, the in-memory fallback when `localStorage.setItem` throws, and `clearToday()`.
- The stubs are scoped to each test (`vi.stubGlobal` + `vi.unstubAllGlobals`) and time is faked, so the tests are deterministic.
- Junie reported no bug in `src/leaderboard.ts`. We agree: the storage-full path was fixed earlier after an independent review, and these tests now lock it in.
- Accepted as is: copied into the repo unchanged. Full suite: 19 tests pass (`npm test`).

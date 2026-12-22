# Junie run: "lock broken" feedback in the tracking drill (2026-12-06 10:15)

**Command** (non-interactive, in a throwaway git worktree of this repo, so nothing it did could touch the real checkout):

```bash
junie --skip-update-check --max-steps=50 --share-anonymous-statistics=false --log-prompt-usage \
      --output-format=json --json-output-file=output.json --task="$(cat TASK.md)"
```

- **Why this task:** an outside review of the demo (our review agent, running on a different model) said the tracking drill gives no feedback when you drift off the target. This is a small, self-contained game-feel feature with a testable core, a good fit for an agent.
- **Model:** Junie Lite (`junie-lite/<model>`), 30 LLM calls, reported cost $0.00 (free tier). Usage is in `output.json`. We masked the underlying model ID as `<model>` here and in that file.
- **What it ran:** `npx tsc --noEmit -p .`, `npx vitest run` (25 tests pass), and `git diff` to check its own work (see `run.log`).
- **Files it changed:** `src/stages/track.ts`, `src/core/audio.ts`, new `tests/track.test.ts` (`changes.diff`). Nothing else, as instructed.

## Review (by the main coding agent)

- `lockBroke()` is pure and matches the spec exactly (was on, now off, still firing, locked ≥ 300 ms, ≥ 400 ms since the last effect). Six tests cover the true case and each false condition.
- `update()` captures the previous lock state and streak before they are overwritten, which is the subtle part; scoring, timing and target movement are untouched.
- Feedback: 8 flare particles at the target, a quiet downward `slip()` tone (volume 0.035, well under `miss()`), and a 180 ms flare-coloured stutter on the tracer.
- Accepted with two cosmetic touches: a doc comment on `lockBroke()` and a trailing newline in the test file. Full suite: 25 tests pass.

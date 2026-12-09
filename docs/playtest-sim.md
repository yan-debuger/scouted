# Simulated playtest

Real-time aim can't be playtested by an LLM agent (each browser action takes seconds), so before real people play, SCOUTED is checked with **simulated players**: `app/e2e/playtest.spec.ts` (run with `PLAYTEST=1 npx playwright test playtest`). The bot runs inside the page on `requestAnimationFrame` and sends pointer events, modelling five levels of player:

| Profile | Reaction | Flick (Fitts' law a + b·log2(D/W+1)) | Endpoint scatter | Tracking lag / prediction | Clicks decoys |
|---|---|---|---|---|---|
| casual | 360 ± 60 ms | 230 + 200 ms/bit | 0.55 r | 170 ms / 40 % | 30 % |
| average | 270 ± 40 ms | 160 + 140 ms/bit | 0.40 r | 120 ms / 65 % | 15 % |
| good | 220 ± 25 ms | 110 + 100 ms/bit | 0.30 r | 80 ms / 80 % | 6 % |
| strong | 200 ± 20 ms | 95 + 88 ms/bit | 0.26 r | 65 ms / 85 % | 4 % |
| elite | 185 ± 15 ms | 80 + 75 ms/bit | 0.22 r | 50 ms / 90 % | 2 % |

These parameters are our assumptions, loosely based on public reaction-time and Fitts'-law figures. The results show whether the curves spread players sensibly. They do **not** show how real people score.

## Round 2 (2026-12-06): harder last third of tracking, steeper tracking curve

30 runs: five levels × three window sizes × two seeds. Before the change every non-casual bot scored 96–97 % on tracking at full size, the tracking sub-score was 100, and **24 of 30 cards said ANCHOR** (the other 6 were ROOKIE). We made the last third of the drill harder (faster strafes, more frequent and snappier direction changes, a vertical jink) and made the tracking score curve steeper at the top (`TRACK_CURVE` in `app/src/scoring.ts`, still monotonic).

| Level | 1600×900 overall · tracking | Roles over all 6 runs |
|---|---|---|
| casual | 8–13 · 16–24 % | ROOKIE ×6 |
| average | 34–37 · 56–58 % | SNIPER ×3, ANCHOR ×3 |
| good | 66–68 · 83–84 % | FLEX ×4, ANCHOR ×2 (small window) |
| strong | 79–80 · 94 % | ANCHOR ×6 |
| elite | 80–82 · 87 % | ENTRY FRAGGER ×3, FLEX ×3 |

**Role spread, 30 runs:** ANCHOR 11 · FLEX 7 · ROOKIE 6 · SNIPER 3 · ENTRY FRAGGER 3 (before: ANCHOR 24 · ROOKIE 6). Every role now appears. Overall scores dropped about 10 points for good and elite players because tracking no longer hands out 100. Good bots now land in Academy Prospect and elite in Pro Ready.

**How the final curve was chosen (with our review agent, 2026-12-06).** We agreed on a test before tuning: all five roles must appear and no role may exceed 40 % of the 30 runs. A first cut (55 % → 33, 85 % → 68) passed. A softer one the review agent suggested so that good players score higher (55 % → 40, 85 % → 76) failed: ANCHOR 15 of 30 and no SNIPER. The final curve, 55 % → 34 and 85 % → 70, passes with ANCHOR at 37 %. The strong bot tracks better than the elite bot (94 % vs 87 %); that comes from the bot's prediction model, not from the game.

Reproduce: `PLAYTEST=1 npx playwright test playtest` in `app/`. The per-run rows are written to `app/test-results/playtest-*.md`.

## Round 1 results (2026-12-06, after the first tracking change below)

Overall score, two seeds each:

| Profile | 1600×900 | 390×450 window |
|---|---|---|
| casual | 6–13 · Warming Up · Rookie | 24–26 · Warming Up · Rookie |
| average | 41–42 · Ranked Grinder | 58–59 · Semi-Pro |
| good | 76–78 · Academy Prospect / Pro Ready | 81–82 · Pro Ready |
| elite | 87–90 · Pro Ready / Franchise Talent | 91 |

## What changed because of it

- **Tracking was too easy.** Before: the average profile scored 68–76 % on target (sub-score 76–87) and became an "Anchor" almost every time. Now the target is smaller (radius 40 → 22, was 46 → 28) and strafes faster (280 → 640 px/s, was 260 → 560). The average profile now gets 47–50 %.

## Open questions (need real players)

- ~~Good and elite players max out tracking, so almost every role is Anchor.~~ Addressed in round 2 above. Real players may still track worse than the bots, so the curve needs one pass with real people before a live event.
- **Small windows score higher** (shorter flicks, and targets keep a minimum size so they stay clickable). The booth runs fullscreen, so the board is fair. Scores from small windows are not comparable.

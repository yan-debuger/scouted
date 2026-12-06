# Simulated playtest

Real-time aim can't be playtested by an LLM agent (each browser action takes seconds), so before real people play, SCOUTED is checked with **simulated players**: `app/e2e/playtest.spec.ts` (run with `PLAYTEST=1 npx playwright test playtest`). The bot runs inside the page on `requestAnimationFrame` and sends pointer events, modelling four kinds of player:

| Profile | Reaction | Flick (Fitts' law a + b·log2(D/W+1)) | Endpoint scatter | Tracking lag / prediction | Clicks decoys |
|---|---|---|---|---|---|
| casual | 360 ± 60 ms | 230 + 200 ms/bit | 0.55 r | 170 ms / 40 % | 30 % |
| average | 270 ± 40 ms | 160 + 140 ms/bit | 0.40 r | 120 ms / 65 % | 15 % |
| good | 220 ± 25 ms | 110 + 100 ms/bit | 0.30 r | 80 ms / 80 % | 6 % |
| elite | 185 ± 15 ms | 80 + 75 ms/bit | 0.22 r | 50 ms / 90 % | 2 % |

These parameters are our assumptions, loosely based on public reaction-time and Fitts'-law figures. The results show whether the curves spread players sensibly. They do **not** show how real people score.

## Results (2026-12-06, after the tracking change below)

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

- **Good and elite players still max out tracking** (92–97 %), so their role is almost always Anchor. This may be the bot (its tracking is smooth), or the drill may still be easy at the top. To be decided after real playtests.
- **Small windows score higher** (shorter flicks, and targets keep a minimum size so they stay clickable). The booth runs fullscreen, so the board is fair. Scores from small windows are not comparable.

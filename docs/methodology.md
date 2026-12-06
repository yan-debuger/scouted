# SCOUTED — Methodology

SCOUTED is a 60-second, mouse-only "combine" for an esports event booth. A player runs three drills that measure skills a pro FPS player actually relies on, and walks away with a scouting card. This document explains what is measured, how, and how the score is built. All numbers here come from `app/src/scoring.ts`, which is the single source of truth and is unit-tested (`app/tests/`).

## Design goals

1. **Booth-first.** Zero tutorial, one input (the mouse), under a minute of play, a clean reset between players, and nothing that degrades over a full day of use.
2. **Measure real skills honestly.** Reaction time, flick speed and accuracy, and tracking are the three aim fundamentals used in competitive FPS. Each drill isolates one of them.
3. **A reason to play twice.** The card gives a role ("Entry Fragger", "Sniper", "Anchor", "Flex"), a tier and a daily rank. People in the queue see today's #1 on the attract screen and the second monitor.

## The three drills

### 01 Reaction (≈15 s)
- Five trials. The screen waits on a dark reticle, then turns **ice blue**; the player clicks anywhere.
- Random delay of 1.1–2.9 s per trial, so the signal cannot be anticipated.
- **Decoys:** from trial 3 on, ~60 % of trials flash **flare orange** first. Clicking a decoy costs points. Discipline (not clicking on the wrong cue) is part of the skill.
- **False starts:** clicking before the signal shows "TOO EARLY" and re-arms the trial. After three false starts in a trial it is recorded as 600 ms, so a run can never stall.
- **Metric:** the *median* of the five trials (robust to one lucky or unlucky click), plus best time, false-start and decoy counts.

### 02 Flick (≈12 s)
- Fourteen targets, one at a time. Each spawns **at least a third of the screen away** from the crosshair, so every kill is a genuine flick and not a micro-adjustment.
- Difficulty ramps over the drill: radius shrinks from 38 to 19 (scaled to screen size, but never below 75 % so a small window stays playable), lifetime drops from 1.55 s to 0.76 s. A ring around the target shows the time left.
- **Metrics:** mean time-to-kill of hits; accuracy = hits / (hits + missed clicks + timeouts); precision = how close to dead center the hits landed (1 = center, 0 = edge). Center hits are called out as "HEAD".

### 03 Tracking (14 s)
- The player holds the mouse button and keeps the crosshair on a target that strafes left and right like a player tapping A/D.
- Strafe speed rises from 280 to 640 px/s (scaled) and the target shrinks from radius 40 to 22; direction changes come faster as the drill goes on (every 1.0–1.5 s at the start, every 0.38–0.7 s at the end), with a little acceleration on each change and a slow vertical drift.
- **The last third is harder:** from second 9.3 on, strafe speed climbs up to 60 % above the base curve, direction changes come up to 55 % sooner with snappier reversals, and a faster vertical jink is added. Without it, good players sat at 96–97 % on target and the drill stopped separating them (see `docs/playtest-sim.md`).
- **Metric:** share of the whole drill spent *firing and on target*. Not holding the button counts as off target, which is how a real spray works. Whenever the button is not held, the screen says "HOLD CLICK ON TARGET / NOT FIRING", and the leaderboard entry records the share of the drill the button was held, so a missed hold can be told apart from a missed aim.

### Between drills: today's pace
After each drill the screen shows that drill's sub-score and either today's best for it on this machine ("TODAY'S BEST 79"), "NEW #1 TODAY", or, on the day's first run, "YOU SET TODAY'S PACE". There is no live ghost.

### Challenge a friend
The phone card page has a CHALLENGE A FRIEND button (the phone's share sheet, or copy the link). The link carries only the initials and the overall score (`?vs=ABC-82`). Opening it shows "CHALLENGE · BEAT ABC'S 82" on the start screen and, on the card screen, whether the run beat it. Nothing is stored and it never touches the booth board.

### Marks: W and TP
- **W (windowed):** the run was played in a window smaller than the screen (not fullscreen, not a kiosk window). Small windows shorten flicks and keep a minimum target size, so their scores are not directly comparable.
- **TP (TRACKPAD MODE):** a switch on the start screen, off by default. Targets are 25 % larger and the tracking drill fires on its own, so no click has to be held while moving. An idle card screen (the player walked away) switches it back off.
- Both are marks only: every run is ranked on the same board. They show on the card, the board and the attract-screen top five, and travel in the QR link.

## Measurement details (latency)

Booth hardware is unknown, so the game is built to add as little latency as possible and to measure from the right moments:

- **Input:** pointer positions come from `pointerrawupdate` where supported (native device rate, not coalesced to frames), falling back to `pointermove` with `getCoalescedEvents()`.
- **Timestamps:** clicks use `event.timeStamp`, which is on the same clock as `performance.now()` and the `requestAnimationFrame` timestamp. Click handling runs immediately, not on the next frame.
- **Stimulus onset:** for reaction, onset is the rAF timestamp of the *first frame that paints the blue screen*, not the moment the timer fired. This removes up to one frame of bias.
- **Rendering:** one `requestAnimationFrame` loop (runs at 120 Hz+ on high-refresh displays), a `desynchronized` 2D canvas, and the **hardware cursor** styled as a crosshair. The cursor is drawn by the OS, so it never lags a frame behind the mouse.
- **Debug overlay** (`Alt+Shift+D`): fps, frame cost, input source and sample rate, and how old the freshest pointer sample is when a frame starts.

What we do not correct for: display scan-out and mouse polling latency. These are constant per booth setup, so they shift everyone equally and do not affect ranking on that day's board.

## Scoring

Each drill maps to a 0–100 sub-score with a clamped curve (linear for reaction and flick, piecewise linear for tracking):

| Drill | 0 points | 100 points | Adjustments |
|---|---|---|---|
| Reaction | median 400 ms | median 160 ms | −6 per false start, −8 per decoy hit |
| Flick | — | — | 55 % speed (950 ms → 0, 320 ms → 1) + 45 % accuracy, +up to 5 for precision |
| Tracking | 15 % on target | 100 % on target | steeper at the top: 55 % → 34, 85 % → 70. On-target time bunches up among skilled players, so the same gain in skill moves the percentage less there. Monotonic everywhere |

**Overall** = 30 % reaction + 40 % flick + 30 % tracking. Flick weighs most because it combines speed and accuracy, the most "pro" of the three.

**Tiers:** 90+ Franchise Talent · 78+ Pro Ready · 64+ Academy Prospect · 48+ Semi-Pro · 30+ Ranked Grinder · below that, Warming Up.

**Role:** the strongest lane decides it: reaction → Entry Fragger, flick → Sniper, tracking → Anchor. If all three sub-scores are within 10 points of each other and the best is at least 50, the role is **Flex**. Below 30 overall no pro role is projected; the card says **Rookie** instead.

**Scout's note:** one deterministic line from the strongest and weakest lane, e.g. "Clean, decisive flicks. Next rep: smoother crosshair on strafes."

## Pro baseline (illustrative)

The card draws an orange marker for a "pro baseline": 170 ms reaction, 430 ms flick time-to-kill at 90 % accuracy, 92 % tracking. **These values are illustrative. They are not measured from any real player or team**, and the card says so in print. They sit near the top of each curve so the marker means "this is what elite looks like" without claiming to be anyone's data.

## Booth operation

- **Attract mode:** title, today's top 5, and today's #1 card ("Beat this score"). One click anywhere starts a run.
- **Clean reset:** after the card, 45 s of inactivity (or "Next player") returns to attract mode and drops all references to the last run. A run is voided if the window is hidden or nobody touches the mouse for 15 s mid-run.
- **Leaderboard:** stored per local calendar day in `localStorage`, so every day starts a fresh board automatically; old days are pruned after 14. The `?board=1` window on the second display updates instantly over `BroadcastChannel` (same machine, no network), with a periodic re-read as a fallback.
- **Offline:** a PWA service worker precaches everything (code, fonts, icons). After one online load the booth runs with Wi-Fi off. This is covered by an automated test.
- **Stability:** a soak test plays many back-to-back runs in one page and checks for console errors and heap growth (heap stayed flat at ~10 MB over the test runs).

## Testing

- `npm test`: Vitest unit tests for the scoring curves, roles, tiers, the QR card payload and the offline leaderboard (the leaderboard tests were written by JetBrains Junie, see `docs/jetbrains-usage.md`).
- `PLAYTEST=1 npx playwright test playtest`: simulated players at four skill levels and three screen sizes (see `docs/playtest-sim.md`).
- `npx playwright test smoke`: plays a full run in Chromium (start → three drills → card → sign → PNG download → phone card link → live board update → auto-reset).
- `npx playwright test offline`: proves the game and board load from the service worker with the network off.
- `SOAK_RUNS=50 npx playwright test soak`: long-run booth stability.
- `scripts/webstorm-inspect.sh`: JetBrains WebStorm headless inspections (see `docs/jetbrains-usage.md`).

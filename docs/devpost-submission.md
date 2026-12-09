# Devpost submission draft: SCOUTED

*Draft text for the Devpost form (Category 3, Event Mini Game). Each section maps to one field. Copy and paste; replace `<YOUTUBE_URL>` once the video is uploaded.*

---

## Project name
SCOUTED

## Elevator pitch (≤ 200 characters)
A 60-second, mouse-only aim combine for esports booths. Three drills (reaction, flick, tracking), then your own pro-style scouting card, plus a live offline leaderboard on the second screen.

## Try it out
- Play: https://yan-debuger.github.io/scouted/
- Booth leaderboard (second screen): https://yan-debuger.github.io/scouted/?board=1
- Code (MIT): https://github.com/yan-debuger/scouted

## Video
<YOUTUBE_URL>

## Built with
TypeScript · Vite · HTML5 Canvas · Web Audio API · Pointer Events · BroadcastChannel · localStorage · PWA (Workbox / vite-plugin-pwa) · Vitest · Playwright · GitHub Actions · GitHub Pages · JetBrains WebStorm · JetBrains Junie

---

## About the project

### Inspiration
Fans at an esports booth spend more time in line than at the screen. We wanted the wait to give them something to take home: a 60-second "combine" like the ones scouts run, measuring the aim skills pros rely on, and ending in a card that says what kind of player you are.

### What it does
- **One click starts a run.** No tutorial; each drill shows a one-line instruction.
  1. **Reaction:** click the instant the screen turns blue. Orange decoys and early clicks cost points.
  2. **Flick:** 14 targets spawn far from your crosshair, shrinking and expiring faster as you go.
  3. **Tracking:** hold fire on a target that strafes like a player tapping A/D.
- **Scouting card:** overall score, tier, projected role (Entry Fragger, Sniper, Anchor, Flex, Rookie) and each drill against a pro baseline labelled illustrative. Sign it with three letters, save it as a PNG, or scan the QR code to open it on your phone. The card lives in the link, so there's no server.
- **Today's pace and friend challenges:** after each drill the game shows your score next to today's best on that machine. On the phone card page, CHALLENGE A FRIEND shares a link that opens the game with your score as the target, with no backend.
- **Second-screen leaderboard (`?board=1`):** updates the instant a run ends, shows when the booth is open, and flashes a full-width banner when someone takes #1. One board per day, kept in the browser.
- **Built for an unattended booth:** it resets itself between players, voids abandoned runs, and runs fully offline after one online load (PWA). Operator hotkeys cover clearing the board, fullscreen and mute.
- **Throughput:** about 90 seconds per player including the card, so roughly 40 players an hour per PC with no staff needed.

### Potential impact
<!-- 2026-12-06 11:42 · planning agent: added this section (rubric: "a credible, specific case for solving a real problem for a real audience"). Only what the code does today; theme.json is marked planned. -->
<!-- 2026-12-06 12:56 · coding agent: the QR code now shows offline (the impact items above say so), theme.json is built (no longer planned), TRACKPAD MODE and the role spread added under Challenges. -->
<!-- 2026-12-06 12:23 · planning agent: revised after our review agent's pass: added the booth problem up front, called 40/hour an upper bound, fixed the QR contradiction (offline the QR is hidden, so the card only leaves the booth while online), shortened the theme.json item. -->
**Who it's for:** fans waiting in line at a Cloud9 or JetBrains booth, and the few people running that booth. A playable demo at a busy booth has to keep the line moving, survive the venue Wi-Fi and run without someone standing next to it. A full game holds one player for minutes, and anything that needs a login or a server stops when the network does. Everything below works in the current build.

- **The line keeps moving.** A run is about 60 seconds of play and roughly 90 seconds per player with the card, so one PC can take around 40 players an hour. That is an upper bound from the drill timings, before players swap seats or photograph their card; we haven't counted a real booth. The people still in line watch the second screen, where today's board changes the moment a run ends.
- **Nobody has to babysit it.** A run with no input for 15 seconds is voided. The card screen hands back to the attract screen after 45 idle seconds. A new board starts at midnight on its own. Staff only touch a few hotkeys: open the board window, clear today's board, fullscreen, mute. A soak test plays back-to-back runs in one page and fails on any console error, or if memory grows by more than 25 MB.
- **Bad venue Wi-Fi doesn't stop it.** After one online load, the game and the second-screen board both run with the network off, and an automated test checks that on every push. There is no server and no account. The only personal data is three optional letters.
- **Fans can take the card home, Wi-Fi or not.** The card is encoded in the link behind its QR code, and the QR code shows even when the booth PC is offline: the player's phone opens the same card over its own data, with no database to run or wipe after the event. A booth PC running a local copy points the link at the public build.
- **It still works after the event.** It's a static site under the MIT license. A team, a college esports club or a LAN party can host it for free on any static host (we use GitHub Pages), and fans can keep playing the same link at home. Each machine keeps its own board for now; a shared LAN board is in What's next.
- **Re-skinning for the next event.** A small `theme.json` next to the game sets the main and accent colours, the event name and a "presented by" line, which show on the start screen, the card and the board. Staff edit one file, with no rebuild, and a bad value falls back to the default. No sponsor logos ship in the repo.
- **What we haven't proven yet.** SCOUTED hasn't run at a real booth. Difficulty curves and role thresholds were tuned with simulated players (bots with modelled reaction times and aim, parameters in `docs/playtest-sim.md`), not with real people, so they need a pass with a real crowd before a live event.

### How we built it
- **Architecture:** offline PWA → one canvas and a `requestAnimationFrame` loop → Web Audio (every sound synthesized, no files) → `BroadcastChannel` to the `?board=1` window → card data encoded in the URL behind the QR code.
- **Honest timing:** `pointerrawupdate` input, the click's own event timestamp, and reaction time measured from the first frame that actually paints the signal.
- **Scoring:** pure, unit-tested functions; curves, weights and the illustrative baselines are documented in `docs/methodology.md`.
- **Testing:** on every push, Playwright plays the full booth loop (three drills, card, signing, PNG, phone link, live board, auto-reset) and checks that the build works offline; GitHub Actions deploys only if everything passes. In-page bot players at four skill levels and three screen sizes tune the difficulty (`docs/playtest-sim.md`).
- **JetBrains tools:** WebStorm's headless inspector reviewed the code at each milestone and found real issues we fixed (a deprecated API in the QR encoder, duplicated particle code, sounds never wired in). Junie, JetBrains' coding agent, ran headless in a throwaway worktree on scoped tasks: it wrote the leaderboard tests and built the tracking drill's "lock broken" feedback with its tests. Every run, its log, token usage, diff and our review are archived in the repo.
- **AI workflow:** built by Yan's Debugger Crew, my multi-agent AI team. Our planning agent designed and reviewed, our coding agent built and tested, our review agent (running on a different model) reviewed the video and visuals, WebStorm and Junie checked and contributed, and a human made the calls (`docs/ai-workflow-story.md`).

### Challenges we ran into
- **Measuring reaction time honestly in a browser.** Timers fire before the frame is visible, so we time from the first painted signal frame and use the click's own event timestamp.
- **Playtesting a millisecond game with AI.** An agent driving a browser takes seconds per action, so we wrote in-page bots with human reaction spread, Fitts'-law flicks along curved paths, and lagged, noisy tracking. They showed the tracking drill was too easy, and we made it harder.
- **Players who don't know they've let go.** The tracking drill shows "NOT FIRING" the moment the button is up, targets never shrink below a playable size in small windows, and small windows get a fullscreen prompt. A TRACKPAD MODE switch on the start screen makes targets 25 % larger and fires on its own during tracking. Trackpad and windowed runs still count on the board, with a TP or W mark beside them.
- **Every card said ANCHOR.** Simulated players showed that anyone decent held the tracking target 96–97 % of the time, so tracking always won and the role never changed. We made the last third of the drill harder and the top of the tracking curve steeper; across 30 simulated runs at five skill levels, all five roles now appear.
- **All-day stability:** Enter presses on the card screen, full browser storage, signing just after midnight and mouse releases outside the window all had to work; each is handled, and the Enter case has a regression test.

### Accomplishments that we're proud of
- Fully offline, second screen included, proven by an automated test.
- A card that looks like a real scouting report and stays honest: the pro baseline is labelled illustrative in print.
- Under 100 KB of code; the whole game, fonts included, is under 1 MB.

### What we learned
- Coding agents shine on small, checkable tasks: one precise task, a step limit, a throwaway copy, and a review before merging.
- In a reaction game, the hard part is measuring time correctly, not drawing the targets.

### What's next for SCOUTED
- Playtests with real people at a booth to tune curves and role thresholds (so far: bots and one informal test).
- A small LAN hub so several booth PCs share one board (today each PC has its own).
- A printable card mode for booths with a receipt printer.

---

## Category-specific notes (if the form asks)
- **Session length:** about 60 seconds of play, about 90 seconds including the card.
- **Controls:** mouse only, one click to start, no tutorial.
- **Reset:** automatic, after 45 s idle on the card screen or via "Next player". A run is voided after 15 s without input.
- **Pro skills tested:** reaction time with decoy discipline, flick speed and accuracy, and tracking.
- **Local leaderboard:** `?board=1` on a second monitor, same machine, BroadcastChannel + localStorage, one board per day, fully offline.
- **Originality:** an independent fan project. All names, art and sounds are original, with no Riot, Cloud9 or game trademarks or assets.

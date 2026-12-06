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
- **Second-screen leaderboard (`?board=1`):** updates the instant a run ends, shows when the booth is open, and flashes a full-width banner when someone takes #1. One board per day, kept in the browser.
- **Built for an unattended booth:** it resets itself between players, voids abandoned runs, and runs fully offline after one online load (PWA). Operator hotkeys cover clearing the board, fullscreen and mute.
- **Throughput:** about 90 seconds per player including the card, so roughly 40 players an hour per PC with no staff needed.

### How we built it
- **Architecture:** offline PWA → one canvas and a `requestAnimationFrame` loop → Web Audio (every sound synthesized, no files) → `BroadcastChannel` to the `?board=1` window → card data encoded in the URL behind the QR code.
- **Honest timing:** `pointerrawupdate` input, the click's own event timestamp, and reaction time measured from the first frame that actually paints the signal.
- **Scoring:** pure, unit-tested functions; curves, weights and the illustrative baselines are documented in `docs/methodology.md`.
- **Testing:** on every push, Playwright plays the full booth loop (three drills, card, signing, PNG, phone link, live board, auto-reset) and checks that the build works offline; GitHub Actions deploys only if everything passes. In-page bot players at four skill levels and three screen sizes tune the difficulty (`docs/playtest-sim.md`).
- **JetBrains tools:** WebStorm's headless inspector reviewed the code at each milestone and found real issues we fixed (a deprecated API in the QR encoder, duplicated particle code, sounds never wired in). Junie, JetBrains' coding agent, ran headless in a throwaway worktree on scoped tasks: it wrote the leaderboard tests and built the tracking drill's "lock broken" feedback with its tests. Every run, its log, token usage, diff and our review are archived in the repo.
- **AI workflow:** Claude (chat) designed and reviewed, Claude Code built and tested, Gemini reviewed the video and visuals, WebStorm and Junie checked and contributed, and a human made the calls (`docs/ai-workflow-story.md`).

### Challenges we ran into
- **Measuring reaction time honestly in a browser.** Timers fire before the frame is visible, so we time from the first painted signal frame and use the click's own event timestamp.
- **Playtesting a millisecond game with AI.** An agent driving a browser takes seconds per action, so we wrote in-page bots with human reaction spread, Fitts'-law flicks along curved paths, and lagged, noisy tracking. They showed the tracking drill was too easy, and we made it harder.
- **Players who don't know they've let go.** The tracking drill shows "NOT FIRING" the moment the button is up, targets never shrink below a playable size in small windows, and small windows get a fullscreen prompt.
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
- An event theme pack (colours, a sponsor slot on the card) and a printable card mode.

---

## Category-specific notes (if the form asks)
- **Session length:** about 60 seconds of play, about 90 seconds including the card.
- **Controls:** mouse only, one click to start, no tutorial.
- **Reset:** automatic, after 45 s idle on the card screen or via "Next player". A run is voided after 15 s without input.
- **Pro skills tested:** reaction time with decoy discipline, flick speed and accuracy, and tracking.
- **Local leaderboard:** `?board=1` on a second monitor, same machine, BroadcastChannel + localStorage, one board per day, fully offline.
- **Originality:** an independent fan project. All names, art and sounds are original, with no Riot, Cloud9 or game trademarks or assets.

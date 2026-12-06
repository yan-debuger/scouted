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
Fans at an esports booth spend more time in line than at the screen. We wanted the wait to give them something to take home: a 60-second "combine" like the ones scouts use, measuring the aim skills pros actually rely on, and ending in a card that says what kind of player you are.

### What it does
- **One click starts a run.** There's no tutorial: each drill shows a one-line instruction.
  1. **Reaction:** click the instant the screen turns blue. Orange decoys punish trigger-happy players, and early clicks are caught.
  2. **Flick:** 14 targets spawn far from your crosshair. They shrink and expire faster as the drill goes on.
  3. **Tracking:** hold the button and stay on a target that strafes like a player tapping A/D.
- **Scouting card:** an overall score, a tier ("Academy Prospect", "Pro Ready"…), a projected role (Entry Fragger, Sniper, Anchor, Flex, or Rookie), and each drill compared against a pro baseline marked as illustrative. Players can sign it with three arcade letters, save it as a PNG, or scan a QR code to open it on their phone. No server is involved: the card is encoded in the link.
- **Booth mode:**
  - The game resets itself between players.
  - A run is voided if the window is hidden or nobody touches the mouse for 15 s.
  - Operator hotkeys clear the day's board, toggle fullscreen and mute, and show a latency overlay.
  - The attract screen shows today's #1 with "Beat this score".
- **Second-screen leaderboard (`?board=1`):** updates instantly on the same machine over BroadcastChannel and keeps a fresh board per day in localStorage. **It needs no Wi-Fi.** The whole game is a PWA: after one online load it runs fully offline, which an automated test checks.

### How we built it
- **Engine and input:** a single 2D canvas and Web Audio. Every sound is synthesized, so there are no asset files. For low latency we use `pointerrawupdate` input, event timestamps, and stimulus timing from the first frame that actually paints the signal. The crosshair is a hardware cursor, and the canvas is `desynchronized`.
- **Scoring:** pure, unit-tested functions. The curves, weights and illustrative baselines are documented in `docs/methodology.md`.
- **Testing:**
  - Playwright plays the full booth loop on every push, from start through the three drills, card, signing, PNG, phone link and live board update to auto-reset.
  - A soak test checks memory over back-to-back runs.
  - An offline test proves the service worker serves everything.
  - GitHub Actions only deploys if all of it passes.
- **JetBrains tools:**
  - **WebStorm's headless inspector** reviewed the code at each milestone. It found a deprecated `escape`/`unescape` in the QR encoder, duplicated particle code, and sound effects that were never wired in. All were fixed, and the before/after reports are archived in the repo.
  - **Junie** (JetBrains' coding agent, CLI) wrote the leaderboard unit tests. It ran headless with a step limit in a throwaway worktree, and we reviewed the result before merging. Its task, log, token usage, diff and our review are archived in the repo.
- **AI workflow:** Claude (chat) designed and reviewed, Claude Code built and tested, WebStorm and Junie checked and contributed, and a human made the calls and handled accounts. The full story is in `docs/ai-workflow-story.md`.

### Challenges we ran into
- **Measuring reaction time honestly in a browser.** Timers fire before the frame is visible, so we time from the rAF timestamp of the first painted signal frame and use the click's own event timestamp.
- **Playtesting a millisecond game with AI.** An LLM agent driving a browser takes seconds per action. We wrote in-page bot players with human-like reaction times, Fitts'-law flicks with scatter and corrections, and lagged tracking, then ran them at four skill levels and three screen sizes. They showed the tracking drill was too easy, and we made it harder (`docs/playtest-sim.md`).
- **A single informal human test, in a tiny browser window,** scored 2 % on tracking even though the player said they held the button. We could not reproduce a lost hold, so we made the state impossible to miss:
  - The game now shows "NOT FIRING" whenever the button is up.
  - Targets keep a minimum size, and the tracking hit area is a little larger than the drawn disc.
  - Small windows get a fullscreen button.
  - The board records how long the button was held, so a missed hold can be told apart from missed aim.
- **All-day booth stability:**
  - The run state machine had to survive Enter presses on the card screen, full browser storage, players signing just after midnight, and mouse buttons released outside the window.
  - An independent review pass found these edge cases.
  - Each is fixed, and the Enter case has a regression test.

### Accomplishments that we're proud of
- It runs fully offline, second screen included, and an automated test proves it.
- The card looks like a real scouting report, yet it's honest: the pro baseline is labeled illustrative in print.
- Every sound is synthesized live and nothing is downloaded at play time. The code is under 100 KB, and the whole game, fonts included, is under 1 MB.
- Two JetBrains tools did small but real work in the loop, and every run is archived in the repo: WebStorm's inspector found issues we fixed, and Junie wrote the leaderboard tests.

### What we learned
- Small, checkable tasks are where coding agents shine: one precise task, a step limit, a throwaway copy, and a human-readable review before merging.
- In a reaction game, the hard part is measuring time correctly, not drawing the targets.

### What's next for SCOUTED
- Playtests with real people at a booth, to tune the curves and the role thresholds. So far only bots and one informal human test have played it.
- A small LAN hub so several booth PCs feed one leaderboard. Today the live board syncs windows on one machine (BroadcastChannel), so each PC has its own board.
- An optional event theme pack (team colors, sponsor slot on the card) driven by a config file.
- A printable card mode for a booth printer.

---

## Category-specific notes (if the form asks)
- **Session length:** about 60 seconds of play, about 90 seconds including the card.
- **Controls:** mouse only, one click to start, no tutorial.
- **Reset:** automatic, after 45 s idle on the card screen or via "Next player". A run is voided after 15 s without input.
- **Pro skills tested:** reaction time with decoy discipline, flick speed and accuracy, and tracking.
- **Local leaderboard:** `?board=1` on a second monitor, same machine, BroadcastChannel + localStorage, one board per day, fully offline.
- **Originality:** an independent fan project. All names, art and sounds are original, with no Riot, Cloud9 or game trademarks or assets.

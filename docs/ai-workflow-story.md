# Two AIs, one human, and an IDE as the referee (draft)

*Draft for the "Best AI-Powered Workflow Story" bonus prize. It covers what actually happened while building SCOUTED, as recorded in the commit history and in `docs/jetbrains-runs/`.*

## The setup

SCOUTED was built by Yan's Debugger Crew, my multi-agent AI team, set up as a small "studio" of AI roles, with one human approving the decisions that matter:

- **Designer / reviewer (our planning agent):** read the hackathon rules, picked the concept (a 60-second aim combine that ends in a scouting card), wrote the spec and a step-by-step handoff file, and reviews each milestone.
- **Builder (our coding agent):** turned the handoff into code, tests and docs, and logged every finished step in a shared project log, so the designer could review without reading a chat transcript.
- **Independent reviewer (JetBrains WebStorm):** ran the IDE's full inspection suite from the command line on every milestone. It is a different tool with different rules, so it catches things the AI that wrote the code does not.
- **Second coding agent (JetBrains Junie):** given narrow, reviewable tasks from the command line, in a throwaway copy of the repo, with the result checked before it was merged.
- **Human:** owns accounts, money and final calls: signing in to services, choosing where to deploy, recording and posting the video.

The roles only talk through files in the repo: a handoff document, a running log, test results and inspection reports. Nothing depends on one chat session's memory, so any session can pick the work up cold.

## What made it work

**1. Tests are the gate, not vibes.** Before any polish, the builder wrote a Playwright test that plays the whole booth loop like a visitor would: start, three drills, card, sign, PNG download, phone link, live leaderboard update, auto-reset. Every later change had to keep it green. A soak test plays back-to-back runs to catch memory growth, and an offline test proves the service worker serves the game with the network off. The bot plays from the game's own debug hooks, so the test checks real gameplay, not mocked state.

**2. A second opinion from a different kind of tool.** After the prototype, WebStorm's headless inspector ran on the code. It flagged a deprecated `escape`/`unescape` pair hiding in the QR code encoder, duplicated particle code, fields that should be `readonly`, and two sound effects that had been written but never wired in. The builder fixed all of them in one commit (`09b0373`), added tests for the encoder (including non-ASCII text), and re-ran the inspector to archive the before/after. Two kinds of WebStorm findings were false positives (CSS classes added at runtime, files in Vite's `public/` folder). We kept them in the report and explained them instead of hiding them.

**3. A fresh reviewer with no stake in the code.** After the polish pass, the builder handed the source to a separate AI agent with no context except the files and a list of things to look for (state-machine bugs, timing, multi-window races, all-day booth stability). It found eight real bugs the tests had not: pressing Enter on the card started a run for nobody, an entry could vanish if browser storage was full, a player signing their card just after midnight lost their name, clicks under 100 ms were credited as an "elite" reaction instead of a guess, and a mouse button released outside the window could stay "held" for the next player. All were fixed in one commit (`2066b9a`), and the Enter bug got a regression test.

**4. Agents hand each other small, checkable jobs.** Junie got one precise task: write unit tests for the offline leaderboard without touching the source. It ran headless with a step limit in a throwaway git worktree, ran the test suite once to check itself, and finished with 19 model calls on the free tier. The builder read the tests, found them sound, and merged them unchanged. The task, log, token usage, diff and review are all archived in `docs/junie-runs/`.

**5. Bots for timing, humans for the rest.** An LLM agent clicking through a browser takes seconds per action, so it can't playtest a reaction game. The human playtested once, and that run surfaced a problem: playing in a small window, they held the button through the tracking drill and scored 2 %. Automated runs could not reproduce a lost hold, so the game now makes the state visible: it says "NOT FIRING" whenever the button is up and records how long it was held. After that, playtesting moved to simulated players: an in-page bot with human-like reaction times, Fitts'-law flicks with scatter and corrections, and lagged tracking, at four skill levels and three screen sizes. It showed the tracking drill was too easy (the average simulated player spent 68–76 % on target), and the drill was made harder. The human's time is kept for what only a human can do: accounts, sign-ins and final calls.

**6. The log is the memory.** Every step ends with one dated line in the project log: what was built, what was decided, what is waiting on the human. When a decision would change the game (for example, asking for initials *after* the run instead of before it), the builder wrote it down and left it for the designer to confirm.

**7. Honest numbers.** The card compares players with a "pro baseline". No real player data was available, so the baseline is illustrative and the card says so in print. The methodology doc lists every scoring curve, and they are unit-tested.

*A note on the git history:* the first eight commits all show 07:41 on 2026-12-06. They were made earlier that morning under a placeholder identity and re-authored to the GitHub account just before the first push, which reset their timestamps. The order and content are unchanged, and the project log kept the original times (06:34 for the prototype to 07:18 for the review fixes).

## Results so far

- A playable, offline-capable booth game with a second-screen leaderboard, built and tested in one working session.
- 34 unit tests (twelve of them written by Junie), 5 end-to-end tests in the default suite (the full booth loop, offline, trackpad mode, challenge link and more) plus opt-in soak, layout and recording specs, a simulated playtest across skill levels and screen sizes, and automated screenshots.
- A demo video played by the same Playwright bot with the network switched off. The page's clock is stepped exactly 1/60 s per captured frame, so the 60 fps footage has no dropped frames, and the game's own Web Audio is rendered on the same clock, so every sound lands on its frame. It is edited by script: narration from a local TTS model checked by speech recognition, an original music bed built from the game's synth voices, and a HyperFrames end card.
- Three archived WebStorm inspection runs and two archived Junie runs.

## Still to come (will be updated honestly)

- Playtests with real people at a booth, to tune the difficulty curve and decide on the open questions in `docs/playtest-sim.md`.

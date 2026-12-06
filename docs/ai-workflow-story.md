# Two AIs, one human, and an IDE as the referee (draft)

*Draft for the "Best AI-Powered Workflow Story" bonus prize. It covers what actually happened while building SCOUTED, as recorded in the commit history and in `docs/jetbrains-runs/`.*

## The setup

SCOUTED was built by a small "studio" of AI roles, with one human approving the decisions that matter:

- **Designer / reviewer (Claude, chat):** read the hackathon rules, picked the concept (a 60-second aim combine that ends in a scouting card), wrote the spec and a step-by-step handoff file, and reviews each milestone.
- **Builder (Claude Code, an agentic coding tool):** turned the handoff into code, tests and docs, and logged every finished step in a shared project log, so the designer could review without reading a chat transcript.
- **Independent reviewer (JetBrains WebStorm):** ran the IDE's full inspection suite from the command line on every milestone. It is a different tool with different rules, so it catches things the AI that wrote the code does not.
- **Human:** owns accounts, money and final calls: signing in to services, choosing where to deploy, recording and posting the video.

The roles only talk through files in the repo: a handoff document, a running log, test results and inspection reports. Nothing depends on one chat session's memory, so any session can pick the work up cold.

## What made it work

**1. Tests are the gate, not vibes.** Before any polish, the builder wrote a Playwright test that plays the whole booth loop like a visitor would: start, three drills, card, sign, PNG download, phone link, live leaderboard update, auto-reset. Every later change had to keep it green. A soak test plays back-to-back runs to catch memory growth, and an offline test proves the service worker serves the game with the network off. The bot plays from the game's own debug hooks, so the test checks real gameplay, not mocked state.

**2. A second opinion from a different kind of tool.** After the prototype, WebStorm's headless inspector ran on the code. It flagged a deprecated `escape`/`unescape` pair hiding in the QR code encoder, duplicated particle code, fields that should be `readonly`, and two sound effects that had been written but never wired in. The builder fixed all of them in one commit (`808980d`), added tests for the encoder (including non-ASCII text), and re-ran the inspector to archive the before/after. Two kinds of WebStorm findings were false positives (CSS classes added at runtime, files in Vite's `public/` folder). We kept them in the report and explained them instead of hiding them.

**3. A fresh reviewer with no stake in the code.** After the polish pass, the builder handed the source to a separate AI agent with no context except the files and a list of things to look for (state-machine bugs, timing, multi-window races, all-day booth stability). It found eight real bugs the tests had not: pressing Enter on the card started a run for nobody, an entry could vanish if browser storage was full, a player signing their card just after midnight lost their name, clicks under 100 ms were credited as an "elite" reaction instead of a guess, and a mouse button released outside the window could stay "held" for the next player. All were fixed in one commit (`bf5e5d7`), and the Enter bug got a regression test.

**4. The log is the memory.** Every step ends with one dated line in the project log: what was built, what was decided, what is waiting on the human. When a decision would change the game (for example, asking for initials *after* the run instead of before it), the builder wrote it down and left it for the designer to confirm.

**5. Honest numbers.** The card compares players with a "pro baseline". No real player data was available, so the baseline is illustrative and the card says so in print. The methodology doc lists every scoring curve, and they are unit-tested.

## Results so far

- A playable, offline-capable booth game with a second-screen leaderboard, built and tested in one working session.
- 12 unit tests, 3 end-to-end tests (smoke, offline, soak), automated screenshots and a draft demo video recorded by the same Playwright bot.
- Two archived WebStorm inspection runs showing the issues found and fixed.

## Still to come (will be updated honestly)

- Junie (JetBrains' coding agent) is installed and scriptable; once it is signed in, we plan to give it narrow, reviewable tasks and archive its output.
- Real playtests with people, to tune the difficulty curve and the pro baseline markers.

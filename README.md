# SCOUTED

**Sixty seconds. Three drills. Your own pro scouting card.**

SCOUTED is a mouse-only aim combine built for an esports event booth. Players run three short drills (reaction, flick, tracking) and get a printed-style scouting card with a projected role, a tier and today's rank. A second monitor shows a live daily leaderboard. Everything runs offline in the browser.

![Attract screen](docs/screens/attract.png)

| Flick drill | Tracking drill | Scout card |
|---|---|---|
| ![Flick](docs/screens/flick.png) | ![Tracking](docs/screens/track.png) | ![Card](docs/screens/card.png) |

<sub>Screenshots come from automated runs of the real build (a bot plays; the earlier board entries are simulated).</sub>

## Play

- **Live build:** https://yan-debuger.github.io/scouted/ (leaderboard: https://yan-debuger.github.io/scouted/?board=1)
- One click anywhere starts. No tutorial: each drill shows a one-line instruction.
  1. **Reaction**: click the instant the screen turns blue. Don't click the orange decoys.
  2. **Flick**: snap to each target and click it. Targets shrink and expire faster as you go.
  3. **Tracking**: hold click and stay on the strafing target.
- At the end you get your card. Sign it with three arcade letters (optional), save it as PNG, or scan the QR code to open it on your phone. The QR code shows even when the booth PC is offline: the card is encoded in the link, and the phone opens it over its own data (a local build points the link at the live build).
- After each drill you see your score for it against today's best on this machine. On your phone's card page, **CHALLENGE A FRIEND** shares a link that opens the game with your score as the target.
- **On a trackpad?** Switch on **TRACKPAD MODE** (top right of the start screen): targets are 25 % larger and tracking fires without holding the button. Those runs are marked **TP**. Runs played in a window smaller than the screen are marked **W**. Both are only marks: every run is ranked on the same board. An idle card screen switches TRACKPAD MODE back off for the next player.

## Run locally

Requires Node.js 20.19+ (tested with Node 26).

```bash
cd app
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in app/dist (PWA, works offline)
npm run preview    # serve the build on http://localhost:4173
```

URL options: `?board=1` live leaderboard · `?mute=1` · `?debug=1` latency overlay · `?seed=N` deterministic run · `?fast=1` short timings for tests.

## Booth setup

1. **Machine:** any laptop or PC with a mouse; a high-refresh monitor is a plus. Use Chrome or Edge.
2. **First load online, then go offline:** open the live build once while connected. The service worker caches everything, and the booth then runs with no Wi-Fi. (Or run `npm run preview` on the booth machine.)
3. **Player screen:** open the game, press `Alt+Shift+F` for fullscreen.
4. **Second monitor:** press `Alt+Shift+B` to open the live board window (or open `?board=1`), drag it to the second display, double-click for fullscreen. It updates instantly after each run, with no network.
5. **Throughput:** about 90 seconds per player including the card, so roughly 40 players an hour per PC, unattended.
6. **Re-skin for your event:** edit `theme.json` in the deployed folder (no rebuild): `primary` and `accent` colours, `eventName` and a `presentedBy` line. They show on the start screen, the card and the board. Invalid values fall back to the defaults, and the reaction signal stays blue. Load the page twice while online so the new theme is cached for offline use. `?theme=name` loads `theme-name.json` instead, to keep several events side by side; `?theme=demo` shows the bundled example (`theme-demo.json`, a made-up event).
7. **One machine per board:** the live board syncs windows on the same computer and browser profile (BroadcastChannel + localStorage). Several booth PCs each keep their own board.
8. **New day, new board:** the board is keyed by the machine's local date, so it rolls over at midnight by itself.

### Operator hotkeys

| Keys | Action |
|---|---|
| `Esc` | Abort the current run, back to attract screen |
| `Alt+Shift+K` (twice) | Clear today's board |
| `Alt+Shift+B` | Open the leaderboard window |
| `Alt+Shift+F` | Toggle fullscreen |
| `Alt+Shift+M` | Mute / unmute |
| `Alt+Shift+D` | Debug overlay (fps, input rate, input age) |
| `Alt+Shift+H` | Show hotkey help |

Between players the game resets itself: 45 s idle on the card screen (or "Next player"), and a run is voided if nobody touches the mouse for 15 s.

## How it works

- **Stack:** TypeScript, Vite, a single 2D canvas, Web Audio (every sound is synthesized, no audio files), `vite-plugin-pwa` for offline. Fonts (Barlow Condensed, JetBrains Mono, both OFL) are bundled.
- **Low latency:** `pointerrawupdate` input, event timestamps, stimulus timed from the first painted frame, hardware crosshair cursor, `desynchronized` canvas.
- **Leaderboard:** `localStorage` per day + `BroadcastChannel` between windows. No server, no accounts, no personal data (three letters at most).
- **Scoring and roles:** see [docs/methodology.md](docs/methodology.md). The pro baseline on the card is **illustrative, not real player data**, and the card says so.

## Tests

```bash
cd app
npm test                           # unit tests (scoring, card payload, leaderboard)
npx playwright install chromium    # once
npx playwright test smoke offline  # full booth loop + offline PWA
SOAK_RUNS=50 npx playwright test soak
```

## Built with JetBrains tools

- **WebStorm** headless inspections on every milestone; findings fixed and archived in `docs/jetbrains-runs/`.
- **Junie** (JetBrains' coding agent, CLI) wrote the leaderboard unit tests and built the tracking drill's "lock broken" feedback with its tests; each run is archived in `docs/junie-runs/`.

Details: [docs/jetbrains-usage.md](docs/jetbrains-usage.md).

## Originality

SCOUTED is an independent fan project inspired by competitive FPS. All names, art, sounds and UI are original. It uses no team, league or game trademarks or assets.

## License

[MIT](LICENSE)

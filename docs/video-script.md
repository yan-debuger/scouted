# SCOUTED — demo video script

## v4 as cut (2026-12-06 15:03 · coding agent)

77.4 s, 1920×1080 at 60 fps. Built by `scripts/make-video.mjs` from the stepped-clock recording in `app/e2e/video.spec.ts`; the edit list and these times are written to `docs/demo/work/edl.json` on every build.

Shots: cold open (flick streak, tracking lock, card stamp) → attract and one-click start → reaction (early click caught, first and last trials) → full flick drill → tracking, including its weaving last stretch and the pace marker → card reveal → split screen (player signs, booth board updates; offline) → phone opens the QR link and taps CHALLENGE A FRIEND → reset to attract → the same start screen re-skinned by `?theme=demo` → JetBrains slide (HyperFrames, `video/jetbrains/`) → end card (HyperFrames, `video/endcard/`: crosshair locks onto the O).

Sound: the game's own Web Audio (rendered on the frame clock, cut with the picture); an original bed from the game's synth voices (`scripts/music-bed.mjs`) under the cold open/attract and from the card reveal to the end card's lock; a sting on the lock; narration by Qwen3-TTS, every line checked by Parakeet speech recognition. Bed ducks about 9 dB and game sound about 4 dB under the voice. Mix -14.3 LUFS, -2.3 dBTP.

| Line | Time | Narration |
|---|---|---|
| n1 | 0:00.3–0:05.5 | Sixty seconds. Mouse only. Every fan in line leaves with a pro-style scouting card. |
| n2 | 0:05.9–0:08.4 | One click starts the combine. No tutorial. |
| n3 | 0:08.9–0:14.8 | Drill one: reaction. Click the instant it turns blue. Jump the gun, and it costs you. |
| n4 | 0:18.4–0:22.4 | Drill two: flicks. Fourteen targets, smaller and faster as you go. |
| n5 | 0:32.1–0:37.9 | Drill three: tracking. Hold on a strafing target. The last stretch speeds up and starts to weave. |
| n6 | 0:38.9–0:40.0 | Your scouting report. |
| n6b | 0:41.1–0:46.4 | A role, a tier, and each drill against an illustrative pro baseline. |
| n7 | 0:46.7–0:51.7 | The booth screen updates live as you sign. No server, no Wi-Fi. |
| n7b | 0:52.1–0:57.3 | Scan the code, and the card opens on a phone, with a link to challenge a friend. |
| n8 | 0:58.1–1:03.4 | Then it resets for the next player. One theme file re-skins it for any event. |
| n9 | 1:03.7–1:11.6 | JetBrains WebStorm's inspector checked every milestone, and Junie, JetBrains' coding agent, built and tested parts of the game. |
| n10 | 1:13.5–1:15.5 | SCOUTED. Built for the booth. |

## Original plan (2026-12-06 07:50 · planning agent)

(target 2:30, hard limit < 3:00)

> Planning agent, 2026-12-06 07:50. Record real play at 60 fps (Playwright video or `screencapture -v`), 1920×1080. Narration via macOS `say` or the user's voice. Use real plays only; if the booth board needs many entries, label the shot "simulated booth session". (2026-12-06 07:50 · planning agent)

| # | Time | On screen | Narration |
|---|---|---|---|
| 1 | 0:00–0:12 | Attract screen, cursor idle, crosshair drifting. | Booth lines are boring. What if waiting in line told you something about yourself? |
| 2 | 0:12–0:20 | Click anywhere → "DRILL 01 / 03 — REACTION". | SCOUTED is a sixty-second combine. One click to start, no tutorial, mouse only. |
| 3 | 0:20–0:45 | Reaction drill: wait, signal, click; show an early click being caught. | Drill one: pure reaction. Click the instant the screen turns. Jump the gun and it counts against you. |
| 4 | 0:45–1:10 | Flick drill with hit sparks, streak counter. | Drill two: flicks. Targets flash in far away; speed and precision both matter. |
| 5 | 1:10–1:30 | Tracking drill. | Drill three: tracking. Stay on a strafing target and keep firing. |
| 6 | 1:30–1:55 | The scouting card animating in: overall score, projected role, stamp, baselines; enter three letters; save PNG. | Then you get your scouting report: reaction, flick and tracking against illustrative pro baselines, a projected role, and a card you can save and share. |
| 7 | 1:55–2:15 | Second window `?board=1` updating live as the card is saved; show it works with Wi-Fi off. | A second screen shows today's top prospects. It updates live and works completely offline, so the booth never depends on venue Wi-Fi. |
| 8 | 2:15–2:30 | Back to attract mode; end card "SCOUTED — built with WebStorm" + repo URL. | It resets itself for the next player. Built with JetBrains WebStorm. SCOUTED. |

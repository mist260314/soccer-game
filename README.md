[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/mist260314/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/mist260314/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# MIDNIGHT DERBY

A floodlit seven-a-side soccer game for the make.fun competition
"Make the best soccer game". **Harbour** (gold, you) host the **Comets**
(red) at a harbour-side ground at night: striped pitch, animated crowd,
ad boards, a TV scorebug with the match clock, live commentary, a radar,
and a full-time stats board.

The game opens in attract mode — the two teams play each other behind the
title — and any key or click puts you in charge of Harbour.

## Play

Serve the `game/` folder with any static server, or:

```
node serve.ts
```

then open http://localhost:8080 in a desktop browser. No network requests,
no assets: everything is drawn with Canvas 2D and every sound (crowd,
whistle, boot, post, goal roar) is synthesized with WebAudio.

## Controls

| Action | Keys |
| --- | --- |
| Move | WASD / arrow keys |
| Pass | J or left click (mouse aims) |
| Shoot | hold K or right mouse to charge, release to strike (mouse picks the corner) |
| Through ball | L |
| Sprint | Shift (watch the stamina bar) |
| Switch player / tackle | Space |
| Difficulty | 1 Rookie · 2 Pro · 3 Legend (on the title screen) |
| Pause / mute / restart | P / M / R |

## The match

Two halves shown as a 90-minute clock, sides swap at half time. Kickoffs
after every goal, throw-ins, corners and goal kicks, pressing and tackling
AI, keepers who dive at shots and launch counters, goal celebrations with
confetti, and a full-time board with possession, shots, on target, passes
and tackles. Street rules: no offside, no fouls — ride the challenge.

## Source layout

- `game/src/world.js` — the pure match simulation (no DOM; headless-testable)
- `game/src/render.js` — stadium, pitch, players, scorebug, radar, banners
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesized stadium audio
- `game/src/shots.js` — deterministic screenshot poses (`?shot=start|play|goal|end&seed=1`)
- `game/src/config.js` — pitch geometry, teams, formations, difficulty
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to `/output`
  and writes the dossier with the vendored make.fun library

MIT licensed. Original teams, names, art and sounds.

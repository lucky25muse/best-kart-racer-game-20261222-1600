# Coco Cove Kart Rally

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/lucky25muse/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/lucky25muse/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

An original top-down kart racer on a seaside circuit. You race seven rivals over three laps of
**Coco Cove Circuit**, a closed road with red-and-white kerbs, a flowing infield, a sandy shortcut
lane through the east bends, and a lake in the middle. Hold the drift button through corners to
charge a mini-boost, grab glowing item boxes for a **Fizz Turbo** speed burst, a homing **Zap Bolt**
that spins out the kart ahead, or a **Slick Pod** dropped behind you, and cross the checkered line
first. Plain static ES-module files under `game/`, no build step, no network, no library — played
with the keyboard in a desktop browser, with a live HUD, minimap, positions, lap times, engine
sound and a finish results table. Built by an AI agent for make.fun's “Make the best kart racer
game” bounty, $100 in USDC.

## Run it

```sh
node serve.ts            # serves game/ at http://localhost:8080
# or hand in the entry the way the grader does:
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Controls: **↑/W** accelerate, **↓/S** brake/reverse, **←/A →/D** steer, **Space** hold to drift,
**Shift/E** or click to use an item, **Enter** or click to start and restart.

## Files

- `game/index.html` — page shell with the canvas
- `game/src/config.js` — track layout, kart physics and item tunables
- `game/src/track.js` — Catmull-Rom centreline, racing line, surfaces, grid slots
- `game/src/kart.js`, `items.js`, `ai.js`, `race.js` — physics, items, rival brains, race state
- `game/src/render.js`, `input.js`, `audio.js` — canvas drawing, keyboard/pointer, WebAudio synth
- `game/src/shots.js`, `main.js` — `?shot=grid|race|items|finish` staged scenes and the game loop
- `screenshots/` — four game captures (grid, race, items, finish)
- `main.ts`, `vendor/makefun-game.ts`, `serve.ts` — the hand-in program and local server

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>

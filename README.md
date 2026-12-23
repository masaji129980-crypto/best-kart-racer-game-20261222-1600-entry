# Sunset Sprint — Kart Racer

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/masaji129980-crypto/best-kart-racer-game-20261222-1600-entry/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/masaji129980-crypto/best-kart-racer-game-20261222-1600-entry/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

[Best kart racer game on make.fun](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

**Sunset Sprint** is a complete top-down 2D kart racer that runs as plain static files —
no build step, no libraries, no network. Open `game/index.html` (or run `node serve.ts`
and visit http://localhost:8080) and race.

## The race

- **6 karts, 3 laps.** You start last on a staggered grid behind five AI rivals
  (Momo, Kiko, Runa, Bobo and Zed) and fight through the field to cross the chequered
  line first.
- **A real circuit.** A smooth spline track with a gold racing line, red-and-white
  curbs, and a **dirt shortcut** that cuts the big corner — a gamble, because the dirt
  is slower than the asphalt it skips.
- **Items that create comebacks.** Drive through a glowing `?` box to pick up a
  **Turbo** boost, an **Oil Slick** to drop behind you, or a **Shield** that eats one
  spin-out. Oil spins any kart that touches it; a shielded kart shrugs it off.
- **Drift and boost feel.** Hold Shift through a corner to drift — the longer you hold
  it, the more the drift meter fills, and a full meter pays out as a mini-boost when you
  let go. Boosts leave a flame trail; going off-road kicks up dust and slows you down.
- **Rubber-band rivals.** AI karts chase a point ahead on the racing line, lift off
  when a rival is right in front of them, and run a touch faster when they fall behind
  you — so the pack stays close and the last lap matters.
- **Full race structure.** Countdown (3-2-1-GO), live lap counter and position, race
  timer with last/best lap, speed bar, item slot, drift meter, a minimap with every
  kart on it, pause, and a results screen with the final standings and your best time
  (kept in the browser between visits).
- **Sound, all synthesised.** A WebAudio engine hum that follows your speed, a bass
  and lead music loop, and effects for the countdown, pickups, boosts, spins and the
  finish fanfare. Press M to mute. No audio files.

## Controls

| Key | Action |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| Shift | Drift (fills the boost meter) |
| Space / X | Use the held item |
| P / Esc | Pause |
| M | Mute |

Touch works too: left half of the screen steers, right half is the throttle.

## How it is built

- `game/src/track.js` — the circuit: a Catmull-Rom spline centreline with arc-length
  lookup, and the shortcut chord mapped onto the lap stretch it bypasses.
- `game/src/kart.js` — one kart's arcade physics: acceleration, steering, drift
  charging, boost, spin-outs and off-road slowdown.
- `game/src/world.js` — the race: grid, countdown, laps, positions, kart bumps and
  the AI drivers.
- `game/src/items.js` — item boxes and oil slicks.
- `game/src/render.js` — all canvas drawing: track, karts, items, HUD, minimap,
  title and results screens.
- `game/src/audio.js` — synthesised WebAudio sounds and music.
- `game/src/input.js`, `game/src/random.js`, `game/src/config.js` — input, seeded
  randomness and every tuning number.
- `game/src/shots.js` — the four screenshot scenes (`?shot=start|grid|play|end`),
  each played forward by an autopilot under the real rules.
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes
  `/output/dossier.json` with the vendored make.fun library.

## Screenshots

1. `1-start.jpg` — the title screen over the attract race.
2. `2-grid.jpg` — the countdown on the starting grid.
3. `3-race.jpg` — mid-race on lap 2, turbo firing.
4. `4-finish.jpg` — the results screen after the finish.

// The race itself: the grid, the countdown, laps, positions, kart-vs-kart bumps and the
// AI rivals. step() advances one fixed step and returns what happened, so the caller can
// play sounds without the world knowing about audio. Nothing here draws or reads input.

import { AI, COUNTDOWN_SECONDS, KART, LAPS_TO_WIN, RACERS } from './config.js';
import { createKart, ITEM_BOOST, ITEM_OIL, ITEM_SHIELD } from './kart.js';
import { createItems } from './items.js';

export const EVENT_PICKUP = 1;
export const EVENT_BOOST = 2;
export const EVENT_SPIN = 4;
export const EVENT_OIL = 8;
export const EVENT_SHIELD = 16;
export const EVENT_LAP = 32;
export const EVENT_FINISH = 64;
export const EVENT_TICK = 128;
export const EVENT_GO = 256;

function angleDiff(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function createWorld(random, track) {
  const entries = RACERS.map((def) => {
    const entry = createKart(def, track);
    // The item system talks to the kart state object, so its methods live on it.
    entry.kart.giveItem = entry.giveItem;
    entry.kart.hitOil = entry.hitOil;
    return entry;
  });
  const karts = entries.map((entry) => entry.kart);
  const player = karts[0];
  const items = createItems(random, track);
  const aiLane = karts.map((kart, i) => (i === 0 ? 0 : [-36, 28, -18, 36, -28][i - 1] ?? 0));

  const state = {
    karts,
    items,
    phase: 'title',
    countdown: COUNTDOWN_SECONDS,
    raceMs: 0,
    playerLap: 0,
    playerPosition: 6,
    results: [],
    bestLapMs: 0,
    lastLapMs: 0,
    message: '',
    messageTimer: 0,
  };
  // The placeholder above is replaced once the grid is set; positions are 1..6.
  state.playerPosition = 6;

  let lapStartMs = 0;
  let lastTickSecond = COUNTDOWN_SECONDS;

  function placeGrid() {
    // Staggered grid just past the start line, so the first crossing of the line is the
    // end of a full lap, not the run-up from the grid. The front row sits furthest past
    // the line (largest arc length, so the positions read right): rivals ahead, the
    // player at the back (30 px further back still, so the player starts strictly last),
    // ready for a comeback through the field.
    const order = [1, 2, 3, 4, 5, 0];
    order.forEach((kartIndex, slot) => {
      const row = Math.floor(slot / 2);
      const side = slot % 2 === 0 ? -42 : 42;
      let arc = 310 - row * 110;
      if (kartIndex === 0) arc -= 30;
      entries[kartIndex].placeOnGrid(arc, side);
    });
    state.results = [];
    state.playerLap = 0;
    state.bestLapMs = 0;
    state.lastLapMs = 0;
    state.raceMs = 0;
    lapStartMs = 0;
    state.message = '';
    state.messageTimer = 0;
  }

  function reset(attract) {
    items.reset();
    placeGrid();
    for (const kart of karts) kart.pace = 1;
    state.phase = attract ? 'title' : 'countdown';
    state.countdown = COUNTDOWN_SECONDS;
    lastTickSecond = COUNTDOWN_SECONDS;
    updatePositions();
  }

  function updatePositions() {
    const order = [...karts].sort((a, b) => b.totalProgress - a.totalProgress);
    state.playerPosition = order.indexOf(player) + 1;
    return order;
  }

  /** The AI's control for one kart: chase a point ahead on the racing line, lift off when a rival is right ahead, and spend items when they help. */
  function aiControl(kart, index) {
    const look = AI.lookAhead * (0.5 + Math.abs(kart.speed) / KART.topSpeed);
    const target = track.pointAt(kart.s + look);
    const lane = aiLane[index];
    const tx = target.x - Math.sin(target.angle) * lane;
    const ty = target.y + Math.cos(target.angle) * lane;
    const want = Math.atan2(ty - kart.y, tx - kart.x);
    const diff = angleDiff(want, kart.heading);
    let throttle = 1;
    if (Math.abs(diff) > 0.9 && Math.abs(kart.speed) > 320) throttle = 0.45;
    // Lift off when a rival is right in front.
    for (const other of karts) {
      if (other === kart) continue;
      const dx = other.x - kart.x;
      const dy = other.y - kart.y;
      const ahead = dx * Math.cos(kart.heading) + dy * Math.sin(kart.heading);
      const side = Math.abs(-dx * Math.sin(kart.heading) + dy * Math.cos(kart.heading));
      if (ahead > 0 && ahead < AI.followGap && side < 40 && other.speed < kart.speed) throttle = 0.3;
    }
    // Rubber-banding: an AI kart behind the player runs a touch faster, one ahead a touch slower.
    const gap = player.totalProgress - kart.totalProgress;
    kart.pace = 0.97 + clamp(gap * AI.rubberBandPerGap, -AI.maxRubberBand, AI.maxRubberBand);
    let useItem = false;
    if (kart.item === ITEM_BOOST && Math.abs(diff) < 0.25 && gap > 150) useItem = true;
    if (kart.item === ITEM_OIL && player.totalProgress > kart.totalProgress - 500 && player.totalProgress < kart.totalProgress) useItem = true;
    if (kart.item === ITEM_SHIELD && kart.shielded === false && random.next() < 0.02) useItem = true;
    return { throttle, steer: clamp(diff * 2.4, -1, 1), drift: false, useItem };
  }

  function bumpKarts() {
    for (let i = 0; i < karts.length; i += 1) {
      for (let j = i + 1; j < karts.length; j += 1) {
        const a = karts[i];
        const b = karts[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = 44;
        if (dist >= min || dist === 0) continue;
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const swap = a.speed * 0.5 + b.speed * 0.5;
        a.speed = a.speed * 0.7 + swap * 0.3;
        b.speed = b.speed * 0.7 + swap * 0.3;
      }
    }
  }

  function finishKart(kart) {
    kart.finished = true;
    kart.finishMs = state.raceMs;
    state.results.push({ name: kart.name, color: kart.color, ms: state.raceMs, player: kart.isPlayer });
    state.results.sort((a, b) => a.ms - b.ms);
  }

  /**
   * One fixed step. `playerControl` is { throttle, steer, drift, useItem } (ignored on the
   * title screen, where every kart runs its AI). Returns an object of what happened.
   */
  function step(dt, playerControl) {
    const happened = {
      flags: 0, playerPickup: false, playerBoost: false, playerSpin: false,
      playerOil: false, playerShield: false, playerLap: false, playerFinished: false,
      tick: false, go: false,
    };
    if (state.phase === 'title') {
      // Attract mode: the whole field races itself behind the title screen.
      for (let i = 0; i < karts.length; i += 1) {
        entries[i].step(dt, aiControl(karts[i], i), (x, y) => items.dropOil(x, y, karts[i]));
      }
      items.step(dt, karts);
      bumpKarts();
      updatePositions();
      return happened;
    }
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      const whole = Math.ceil(state.countdown);
      if (whole < lastTickSecond && whole > 0) {
        lastTickSecond = whole;
        happened.tick = true;
        happened.flags |= EVENT_TICK;
      }
      if (state.countdown <= 0) {
        state.phase = 'race';
        happened.go = true;
        happened.flags |= EVENT_GO;
      }
      return happened;
    }
    if (state.phase === 'done') {
      // The results screen: finished karts coast, the rest keep racing to the line.
      for (let i = 0; i < karts.length; i += 1) {
        entries[i].step(dt, aiControl(karts[i], i), (x, y) => items.dropOil(x, y, karts[i]));
      }
      items.step(dt, karts);
      bumpKarts();
      return happened;
    }

    // Racing.
    state.raceMs += dt * 1000;
    const playerItemBefore = player.item;
    const playerBoostBefore = player.boostTimer;
    const playerShieldBefore = player.shielded;
    const playerLapBefore = player.lap;
    const playerSpinBefore = player.spinTimer;

    entries[0].step(dt, playerControl, (x, y) => items.dropOil(x, y, player));
    for (let i = 1; i < karts.length; i += 1) {
      entries[i].step(dt, aiControl(karts[i], i), (x, y) => items.dropOil(x, y, karts[i]));
    }
    items.step(dt, karts);
    bumpKarts();

    if (player.item !== playerItemBefore) {
      if (playerItemBefore !== 0 && player.item === 0) {
        if (playerItemBefore === ITEM_BOOST && player.boostTimer > playerBoostBefore) {
          happened.playerBoost = true;
          happened.flags |= EVENT_BOOST;
        } else if (playerItemBefore === ITEM_OIL) {
          happened.playerOil = true;
          happened.flags |= EVENT_OIL;
        } else if (playerItemBefore === ITEM_SHIELD && player.shielded && !playerShieldBefore) {
          happened.playerShield = true;
          happened.flags |= EVENT_SHIELD;
        }
      } else if (player.item !== 0 && playerItemBefore === 0) {
        happened.playerPickup = true;
        happened.flags |= EVENT_PICKUP;
      }
    }
    if (player.spinTimer > 0 && playerSpinBefore === 0) {
      happened.playerSpin = true;
      happened.flags |= EVENT_SPIN;
    }
    if (player.lap > playerLapBefore) {
      const lapMs = state.raceMs - lapStartMs;
      lapStartMs = state.raceMs;
      state.lastLapMs = lapMs;
      if (state.bestLapMs === 0 || lapMs < state.bestLapMs) state.bestLapMs = lapMs;
      state.playerLap = player.lap;
      happened.playerLap = true;
      happened.flags |= EVENT_LAP;
      if (player.lap >= LAPS_TO_WIN) {
        finishKart(player);
        happened.playerFinished = true;
        happened.flags |= EVENT_FINISH;
        state.phase = 'done';
      }
    }
    for (let i = 1; i < karts.length; i += 1) {
      const kart = karts[i];
      if (!kart.finished && kart.lap >= LAPS_TO_WIN) finishKart(kart);
    }
    if (state.messageTimer > 0) state.messageTimer -= dt;
    updatePositions();
    return happened;
  }

  function startRace() {
    reset(false);
  }

  function toTitle() {
    reset(true);
  }

  reset(true);
  return { state, items, reset, step, startRace, toTitle, track, player };
}

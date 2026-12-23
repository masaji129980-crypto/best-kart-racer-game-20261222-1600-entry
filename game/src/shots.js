// The screenshot scenes behind ?shot=start|grid|play|end. Each one plays the real rules
// forward from a fresh race for a fixed number of steps, steered by an autopilot that
// chases a point ahead on the racing line, so the frame is what a short game really looks
// like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;
const TITLE_SECONDS = 9;
const GRID_SECONDS = 0.6;
const PLAY_SECONDS = 28;
const END_LIMIT_SECONDS = 300;

function angleDiff(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Steer toward a point ahead on the centreline; full throttle, brake for sharp turns. */
function autopilot(world, kart) {
  const look = 240 + Math.abs(kart.speed) * 0.35;
  const target = world.track.pointAt(kart.s + look);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = angleDiff(want, kart.heading);
  let throttle = 1;
  if (Math.abs(diff) > 0.8 && Math.abs(kart.speed) > 300) throttle = 0.4;
  // Drift through the sharpest corners, like a player would.
  const drift = Math.abs(diff) > 0.7 && Math.abs(kart.speed) > 200;
  return { throttle, steer: Math.max(-1, Math.min(1, diff * 2.4)), drift, useItem: kart.item !== 0 && Math.abs(diff) < 0.3 };
}

function runSteps(world, seconds, drivePlayer) {
  const steps = Math.round(seconds / SAMPLE);
  for (let index = 0; index < steps; index += 1) {
    const player = world.state.karts[0];
    const control = drivePlayer ? autopilot(world, player) : { throttle: 0, steer: 0, drift: false, useItem: false };
    const happened = world.step(SAMPLE, control);
    if (happened.playerFinished) break;
    if (world.state.phase === 'done') break;
  }
}

/**
 * Set the world to the named scene and return the screen to draw over it.
 * start: title over the attract race. grid: the countdown on the starting grid.
 * play: mid-race, lap 2, with a boost firing. end: the results after the finish.
 */
export function stageShot(name, world) {
  if (name === 'start') {
    world.reset(true);
    runSteps(world, TITLE_SECONDS, false);
    return { screen: SCREEN_TITLE, countdown: null };
  }
  if (name === 'grid') {
    world.startRace();
    runSteps(world, GRID_SECONDS, false);
    return { screen: SCREEN_PLAY, countdown: null };
  }
  if (name === 'end') {
    world.startRace();
    // Drive the player until the race is done (or the limit, for a slow seed).
    for (let index = 0; index < END_LIMIT_SECONDS / SAMPLE; index += 1) {
      const player = world.state.karts[0];
      const happened = world.step(SAMPLE, autopilot(world, player));
      if (world.state.phase === 'done' || happened.playerFinished) break;
    }
    return { screen: SCREEN_OVER, countdown: null };
  }
  // play: race to lap 2, then hand the player a boost and fire it for the frame.
  world.startRace();
  runSteps(world, PLAY_SECONDS, true);
  const player = world.state.karts[0];
  if (player.item === 0) player.item = 1;
  player.boostTimer = Math.max(player.boostTimer, 1.2);
  return { screen: SCREEN_PLAY, countdown: null };
}

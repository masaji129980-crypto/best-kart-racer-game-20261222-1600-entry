// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, countdown/race, paused and results.
//
// ?seed=N fixes the item rolls and AI lanes. ?shot=start|grid|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_ITEM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = createTrack();
const world = createWorld(createRandom(seed), track);
const renderer = createRenderer(canvas, track);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, readBest(), performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.startRace();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Racing. 3 laps. You start last — fight through the field.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const playerResult = world.state.results.find((r) => r.player);
    if (playerResult && (best === 0 || playerResult.ms < best)) {
      best = playerResult.ms;
      saveBest(best);
    }
    audio.engineOff();
    audio.fanfare();
    announce(`Finished ${playerResult ? playerResult.ms : 'the race'}. Press Space to race again.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (input.mutePressed()) audio.setMuted(!audio.isMuted());
    // Space is the item button while racing, and the start button on the title and
    // results screens (the panels tell the player to press Space to start).
    const confirm = (actions & ACTION_CONFIRM)
      || ((actions & ACTION_ITEM) && (screen === SCREEN_TITLE || screen === SCREEN_OVER));
    if (confirm) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.engineOff();
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
    return actions;
  }

  function step(actions) {
    const control = {
      throttle: input.throttle(),
      steer: input.direction(),
      drift: input.drifting(),
      useItem: Boolean(actions & ACTION_ITEM),
    };
    const happened = world.step(STEP, control);
    if (happened.tick) audio.beep(false);
    if (happened.go) audio.beep(true);
    if (happened.playerPickup) audio.pickup();
    if (happened.playerBoost) audio.boost();
    if (happened.playerSpin) audio.spin();
    if (happened.playerOil) audio.oilDrop();
    if (happened.playerShield) audio.shield();
    if (happened.playerFinished) endGame();
    const player = world.state.karts[0];
    if (screen === SCREEN_PLAY && world.state.phase === 'race') {
      audio.engine(Math.abs(player.speed) / 760, player.boostTimer > 0);
    } else {
      audio.engineOff();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, now / 1000);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.engineOff();
      announce('Paused.');
    }
  });

  announce('Sunset Sprint. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

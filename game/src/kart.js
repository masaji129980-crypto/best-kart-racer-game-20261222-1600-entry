// One kart's arcade physics: accelerate, brake, steer, drift with a charge that pays out
// as a mini-boost, boost, spin-out, and off-road slowdown. No drawing and no input here —
// the world feeds it a control each step ({ throttle, steer, drift, useItem }).

import { KART, TRACK } from './config.js';

export const ITEM_NONE = 0;
export const ITEM_BOOST = 1;
export const ITEM_OIL = 2;
export const ITEM_SHIELD = 3;

export function createKart(def, track) {
  const kart = {
    name: def.name,
    color: def.color,
    helmet: def.helmet,
    isPlayer: def.player,
    x: 0, y: 0, heading: 0,
    speed: 0,
    s: 0, lap: 0, totalProgress: 0,
    finished: false, finishMs: 0,
    item: ITEM_NONE,
    shielded: false,
    boostTimer: 0,
    spinTimer: 0,
    driftTimer: 0,
    driftCharge: 0,
    driftDirection: 0,
    offRoad: false,
    onShortcut: false,
    /** Rubber-band pace multiplier, set by the world (1 = par). */
    pace: 1,
    trackIndex: 0,
    prevS: 0,
    trail: [],
  };

  function placeOnGrid(arc, across) {
    const spot = track.placeAt(arc, across);
    kart.x = spot.x;
    kart.y = spot.y;
    kart.heading = spot.angle;
    kart.speed = 0;
    kart.s = ((arc % track.length) + track.length) % track.length;
    kart.prevS = kart.s;
    kart.lap = 0;
    kart.totalProgress = kart.s;
    kart.finished = false;
    kart.finishMs = 0;
    kart.item = ITEM_NONE;
    kart.shielded = false;
    kart.boostTimer = 0;
    kart.spinTimer = 0;
    kart.driftTimer = 0;
    kart.driftCharge = 0;
    kart.trail = [];
  }

  function topSpeed() {
    if (kart.boostTimer > 0) return KART.boostSpeed;
    if (kart.offRoad) return KART.offRoadTopSpeed;
    return KART.topSpeed * kart.pace;
  }

  /**
   * One fixed step. `control` is { throttle, steer, drift, useItem }; `onDropOil` is called
   * with (x, y) when this kart spends an oil item. Returns 'oil' when an oil slick was dropped.
   */
  function step(dt, control, onDropOil) {
    if (kart.finished) {
      // A finished kart coasts on, so the pack keeps racing behind the results screen.
      kart.speed = Math.max(0, kart.speed - KART.brake * dt * 0.5);
    } else if (kart.spinTimer > 0) {
      kart.spinTimer -= dt;
      kart.heading += 9 * dt * kart.driftDirection;
      kart.speed = Math.max(0, kart.speed - KART.brake * dt);
    } else {
      const accel = kart.offRoad ? KART.offRoadAccel : KART.accel;
      if (control.throttle > 0) kart.speed += accel * dt;
      else if (control.throttle < 0) {
        kart.speed -= (kart.speed > 0 ? KART.brake : KART.accel * 0.6) * dt;
        if (kart.speed < -KART.reverseSpeed) kart.speed = -KART.reverseSpeed;
      } else {
        kart.speed -= Math.sign(kart.speed) * 140 * dt;
        if (Math.abs(kart.speed) < 8) kart.speed = 0;
      }
      const cap = topSpeed();
      if (kart.speed > cap) kart.speed = Math.max(cap, kart.speed - KART.brake * 1.4 * dt);

      // Steering: sharper at low speed, and sharper still while drifting.
      const speedFactor = Math.max(0.35, 1 - Math.abs(kart.speed) / (KART.topSpeed * 1.6));
      let turn = control.steer * KART.steerRate * speedFactor;
      if (control.drift && Math.abs(kart.speed) > 120) {
        turn *= KART.driftTurnBonus;
        kart.driftTimer += dt;
        kart.driftCharge = Math.min(1, kart.driftTimer / KART.driftChargeSeconds);
        kart.driftDirection = control.steer !== 0 ? control.steer : kart.driftDirection || 1;
      } else {
        if (kart.driftCharge >= 1 && Math.abs(kart.speed) > 120) {
          kart.boostTimer = Math.max(kart.boostTimer, 0.9);
        }
        kart.driftTimer = 0;
        kart.driftCharge = 0;
      }
      kart.heading += turn * dt * Math.sign(kart.speed || 1);
    }
    if (kart.boostTimer > 0) kart.boostTimer -= dt;

    kart.x += Math.cos(kart.heading) * kart.speed * dt;
    kart.y += Math.sin(kart.heading) * kart.speed * dt;

    // Where am I on the circuit, and am I on the road at all?
    const near = track.nearest(kart.x, kart.y, kart.trackIndex);
    kart.trackIndex = near.index;
    kart.onShortcut = near.onShortcut;
    kart.offRoad = near.dist > TRACK.halfWidth;
    if (kart.offRoad) {
      kart.speed = Math.max(-KART.reverseSpeed, Math.min(kart.speed, KART.offRoadTopSpeed));
      if (Math.abs(kart.speed) > 60 && kart.trail.length < 40) {
        kart.trail.push({ x: kart.x, y: kart.y, life: 0.5 });
      }
    }
    for (let i = kart.trail.length - 1; i >= 0; i -= 1) {
      kart.trail[i].life -= dt;
      if (kart.trail[i].life <= 0) kart.trail.splice(i, 1);
    }

    // Lap counting from the arc-length delta: crossing the start line wraps s, which is a lap.
    const delta = near.s - kart.prevS;
    kart.prevS = near.s;
    kart.s = near.s;
    if (delta < -track.length / 2) kart.lap += 1;
    else if (delta > track.length / 2) kart.lap -= 1;
    kart.totalProgress = kart.lap * track.length + kart.s;

    if (control.useItem) useItem(onDropOil);
    return null;
  }

  function useItem(onDropOil) {
    if (kart.item === ITEM_NONE || kart.spinTimer > 0) return;
    if (kart.item === ITEM_BOOST) {
      kart.boostTimer = KART.boostSeconds;
    } else if (kart.item === ITEM_OIL) {
      if (onDropOil) onDropOil(kart.x - Math.cos(kart.heading) * 30, kart.y - Math.sin(kart.heading) * 30);
    } else if (kart.item === ITEM_SHIELD) {
      kart.shielded = true;
    }
    kart.item = ITEM_NONE;
  }

  /** Hit an oil slick: spin out, unless a shield eats the hit instead. */
  function hitOil() {
    if (kart.spinTimer > 0 || kart.finished) return false;
    if (kart.shielded) {
      kart.shielded = false;
      return false;
    }
    kart.spinTimer = KART.spinSeconds;
    kart.driftDirection = Math.random() < 0.5 ? -1 : 1;
    kart.speed *= 0.45;
    return true;
  }

  function giveItem(kind) {
    if (kart.item === ITEM_NONE) kart.item = kind;
  }

  return { kart, placeOnGrid, step, hitOil, giveItem, useItem };
}

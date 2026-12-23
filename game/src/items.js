// Item boxes on the circuit and the oil slicks racers drop. A box gives a random item
// (boost, oil or shield) and respawns after a few seconds; a slick spins out the next
// kart that touches it, unless that kart is shielded.

import { ITEM, TRACK } from './config.js';
import { ITEM_BOOST, ITEM_OIL, ITEM_SHIELD } from './kart.js';

export function createItems(random, track) {
  const boxes = TRACK.itemBoxes.map((spot) => {
    const place = track.placeAt(spot.at * track.length, spot.across);
    return { x: place.x, y: place.y, active: true, respawn: 0, spin: random.range(0, Math.PI * 2) };
  });
  const slicks = [];

  function rollItem() {
    const roll = random.next();
    if (roll < 0.4) return ITEM_BOOST;
    if (roll < 0.75) return ITEM_OIL;
    return ITEM_SHIELD;
  }

  function step(dt, karts) {
    for (const box of boxes) {
      box.spin += dt * 2;
      if (!box.active) {
        box.respawn -= dt;
        if (box.respawn <= 0) box.active = true;
      }
    }
    for (let i = slicks.length - 1; i >= 0; i -= 1) {
      slicks[i].life -= dt;
      if (slicks[i].life <= 0) slicks.splice(i, 1);
    }
    // Pickups: a kart within a box's reach takes it.
    for (const kart of karts) {
      if (kart.spinTimer > 0) continue;
      for (const box of boxes) {
        if (!box.active) continue;
        const dx = kart.x - box.x;
        const dy = kart.y - box.y;
        if (dx * dx + dy * dy < 42 * 42) {
          box.active = false;
          box.respawn = ITEM.boxRespawnSeconds;
          // giveItem / hitOil are attached to each kart's state object by the world.
          if (typeof kart.giveItem === 'function') kart.giveItem(rollItem());
        }
      }
      // Slicks: the kart that dropped it is immune for its first second.
      for (const slick of slicks) {
        if (slick.owner === kart && slick.life > ITEM.oilLifeSeconds - 1) continue;
        const dx = kart.x - slick.x;
        const dy = kart.y - slick.y;
        if (dx * dx + dy * dy < ITEM.oilRadius * ITEM.oilRadius) {
          if (typeof kart.hitOil === 'function' && kart.hitOil()) {
            slick.life = 0;
          }
        }
      }
    }
  }

  function dropOil(x, y, owner) {
    slicks.push({ x, y, owner, life: ITEM.oilLifeSeconds });
  }

  function reset() {
    for (const box of boxes) {
      box.active = true;
      box.respawn = 0;
    }
    slicks.length = 0;
  }

  return { boxes, slicks, step, dropOil, reset };
}

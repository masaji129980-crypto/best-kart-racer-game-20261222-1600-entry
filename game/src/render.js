// Drawing only: the world's state and the current screen in, pixels out. The camera follows
// the player kart across the circuit; the HUD, panels and minimap are drawn in screen space.
// Flat shapes and canvas text, no images and no network.

import { FONT, LAPS_TO_WIN, PALETTE, TRACK } from './config.js';
import { ITEM_BOOST, ITEM_OIL, ITEM_SHIELD } from './kart.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const VIEW = { width: 1280, height: 720 };
const ITEM_NAMES = { [ITEM_BOOST]: 'TURBO', [ITEM_OIL]: 'OIL SLICK', [ITEM_SHIELD]: 'SHIELD' };
const ITEM_COLORS = { [ITEM_BOOST]: '#ff9a3d', [ITEM_OIL]: '#3a2f28', [ITEM_SHIELD]: '#7fe3ff' };

function formatMs(ms) {
  const total = Math.max(0, Math.round(ms));
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const tenths = Math.floor((total % 1000) / 100);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  const bounds = track.bounds();
  const fonts = new Map();
  // Deterministic grass patches so the infield is not a flat slab.
  const patches = [];
  {
    let seed = 1234567;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let t = seed;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < 90; i += 1) {
      patches.push({
        x: bounds.minX + rnd() * (bounds.maxX - bounds.minX),
        y: bounds.minY + rnd() * (bounds.maxY - bounds.minY),
        r: 24 + rnd() * 70,
      });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
  }

  function text(value, x, y, size, color, align = 'left', weight = '') {
    const key = `${weight}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    ctx.font = fonts.get(key);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function tracePath(points) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
  }

  function drawTrack() {
    // Grass and patches across the visible world.
    ctx.fillStyle = PALETTE.grassDark;
    ctx.fillRect(bounds.minX, bounds.minY, bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
    ctx.fillStyle = PALETTE.grassLight;
    for (const p of patches) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // The shortcut chord: a dirt strip with chevrons, cutting the corner it bypasses.
    ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.dirtEdge;
    ctx.lineWidth = 76;
    ctx.beginPath();
    ctx.moveTo(track.shortcutA.x, track.shortcutA.y);
    ctx.lineTo(track.shortcutB.x, track.shortcutB.y);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.dirt;
    ctx.lineWidth = 62;
    ctx.beginPath();
    ctx.moveTo(track.shortcutA.x, track.shortcutA.y);
    ctx.lineTo(track.shortcutB.x, track.shortcutB.y);
    ctx.stroke();
    const chevrons = 5;
    for (let i = 1; i <= chevrons; i += 1) {
      const t = i / (chevrons + 1);
      const x = track.shortcutA.x + (track.shortcutB.x - track.shortcutA.x) * t;
      const y = track.shortcutA.y + (track.shortcutB.y - track.shortcutA.y) * t;
      const angle = Math.atan2(track.shortcutB.y - track.shortcutA.y, track.shortcutB.x - track.shortcutA.x);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.strokeStyle = PALETTE.startLine;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-8, -14);
      ctx.lineTo(10, 0);
      ctx.lineTo(-8, 14);
      ctx.stroke();
      ctx.restore();
    }

    // The circuit: red rim, white dashed curb, asphalt, gold racing line.
    ctx.lineJoin = 'round';
    ctx.strokeStyle = PALETTE.curbRed;
    ctx.lineWidth = (TRACK.halfWidth + 7) * 2;
    tracePath(track.samples);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.curbWhite;
    ctx.setLineDash([46, 46]);
    ctx.lineWidth = (TRACK.halfWidth + 7) * 2;
    tracePath(track.samples);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK.halfWidth * 2;
    tracePath(track.samples);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.racingLine;
    ctx.lineWidth = TRACK.racingLineWidth;
    ctx.setLineDash([30, 34]);
    tracePath(track.samples);
    ctx.stroke();
    ctx.setLineDash([]);

    // The chequered start line across the track at s = 0.
    const start = track.pointAt(0);
    const nx = -Math.sin(start.angle);
    const ny = Math.cos(start.angle);
    const squares = 8;
    for (let i = 0; i < squares; i += 1) {
      for (let j = 0; j < 2; j += 1) {
        const across = -TRACK.halfWidth + (i + 0.5) * ((TRACK.halfWidth * 2) / squares);
        const along = (j - 0.5) * 14;
        ctx.fillStyle = (i + j) % 2 === 0 ? '#111111' : PALETTE.startLine;
        ctx.fillRect(
          start.x + nx * across + Math.cos(start.angle) * along - 7,
          start.y + ny * across + Math.sin(start.angle) * along - 7,
          14, 14,
        );
      }
    }
  }

  function drawItems(state) {
    for (const slick of state.items.slicks) {
      ctx.fillStyle = PALETTE.oil;
      ctx.beginPath();
      ctx.ellipse(slick.x, slick.y, ITEM_OIL_RADIUS_X, ITEM_OIL_RADIUS_Y, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.ellipse(slick.x - 6, slick.y - 5, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const box of state.items.boxes) {
      if (!box.active) continue;
      const bob = Math.sin(box.spin) * 3;
      const glow = 0.5 + 0.3 * Math.sin(box.spin * 2);
      ctx.save();
      ctx.translate(box.x, box.y + bob);
      ctx.rotate(Math.sin(box.spin * 0.6) * 0.12);
      ctx.fillStyle = `rgba(127,227,255,${0.25 + glow * 0.25})`;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.itemBox;
      roundRect(ctx, -17, -17, 34, 34, 7);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      text('?', 0, 9, 26, '#12303f', 'center', 'bold ');
      ctx.restore();
    }
  }

  function drawKart(kart, isPlayer, time) {
    // Drift smoke and off-road dust trail.
    for (const puff of kart.trail) {
      ctx.fillStyle = `rgba(220,210,190,${Math.max(0, puff.life)})`;
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.rotate(kart.heading);
    if (kart.boostTimer > 0) {
      ctx.fillStyle = PALETTE.boostFlame;
      const flick = 18 + Math.sin(time * 40) * 8;
      ctx.beginPath();
      ctx.moveTo(-22, -10);
      ctx.lineTo(-22 - flick, 0);
      ctx.lineTo(-22, 10);
      ctx.closePath();
      ctx.fill();
    }
    // Wheels.
    ctx.fillStyle = '#151515';
    ctx.fillRect(-16, -17, 12, 7);
    ctx.fillRect(6, -17, 12, 7);
    ctx.fillRect(-16, 10, 12, 7);
    ctx.fillRect(6, 10, 12, 7);
    // Body.
    ctx.fillStyle = kart.color;
    roundRect(ctx, -23, -14, 46, 28, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(-6, -14, 10, 28);
    // Driver helmet.
    ctx.fillStyle = kart.helmet;
    ctx.beginPath();
    ctx.arc(2, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#bfe9ff';
    ctx.beginPath();
    ctx.arc(5, 0, 4.5, -1.2, 1.2);
    ctx.fill();
    if (kart.shielded) {
      ctx.strokeStyle = PALETTE.shield;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 32 + Math.sin(time * 6) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    // Name tag and the player's marker arrow.
    text(kart.name, kart.x, kart.y - 34, 15, '#ffffff', 'center', 'bold ');
    if (isPlayer) {
      const bounce = Math.sin(time * 5) * 3;
      ctx.fillStyle = PALETTE.racingLine;
      ctx.beginPath();
      ctx.moveTo(kart.x, kart.y - 56 + bounce);
      ctx.lineTo(kart.x - 8, kart.y - 68 + bounce);
      ctx.lineTo(kart.x + 8, kart.y - 68 + bounce);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawWorld(state, time) {
    const player = state.karts[0];
    const camX = player.x + Math.cos(player.heading) * Math.abs(player.speed) * 0.22;
    const camY = player.y + Math.sin(player.heading) * Math.abs(player.speed) * 0.22;
    const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.grassDark;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, canvas.width / 2 - camX * scale, canvas.height / 2 - camY * scale);
    drawTrack();
    drawItems(state);
    // Karts behind the player draw first so the player is on top.
    const order = [...state.karts].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const kart of order) drawKart(kart, kart.isPlayer, time);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawHud(state, bestMs) {
    const player = state.karts[0];
    const w = canvas.width;
    const h = canvas.height;
    // Top-left: lap and position.
    panel(18, 16, 250, 96);
    text(`LAP ${Math.min(player.lap + 1, LAPS_TO_WIN)}/${LAPS_TO_WIN}`, 36, 52, 30, PALETTE.text, 'left', 'bold ');
    text(ordinal(state.playerPosition), 36, 92, 30, PALETTE.racingLine, 'left', 'bold ');
    text(`of ${state.karts.length}`, 118, 92, 20, PALETTE.muted, 'left');
    // Top-right: race time, last lap, best lap.
    panel(w - 268, 16, 250, 96);
    text(formatMs(state.raceMs), w - 36, 52, 30, PALETTE.text, 'right', 'bold ');
    text(`Last ${state.lastLapMs ? formatMs(state.lastLapMs) : '--:--.-'}`, w - 36, 80, 17, PALETTE.muted, 'right');
    text(`Best ${state.bestLapMs ? formatMs(state.bestLapMs) : bestMs ? formatMs(bestMs) : '--:--.-'}`, w - 36, 102, 17, PALETTE.muted, 'right');
    // Bottom-right: held item and drift charge.
    panel(w - 288, h - 118, 270, 100);
    text('ITEM  [SPACE] · DRIFT  [SHIFT]', w - 270, h - 88, 14, PALETTE.muted, 'left', 'bold ');
    if (player.item) {
      ctx.fillStyle = ITEM_COLORS[player.item];
      roundRect(ctx, w - 270, h - 76, 42, 42, 8);
      ctx.fill();
      text(player.item === ITEM_BOOST ? '»' : player.item === ITEM_OIL ? '●' : '◉', w - 249, h - 46, 24, '#ffffff', 'center', 'bold ');
      text(ITEM_NAMES[player.item], w - 220, h - 48, 20, PALETTE.text, 'left', 'bold ');
    } else {
      text('empty — grab a ? box', w - 270, h - 48, 16, PALETTE.muted, 'left');
    }
    // Drift charge bar.
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    roundRect(ctx, w - 270, h - 30, 234, 10, 5);
    ctx.fill();
    if (player.driftCharge > 0) {
      ctx.fillStyle = player.driftCharge >= 1 ? PALETTE.boostFlame : PALETTE.racingLine;
      roundRect(ctx, w - 270, h - 30, 234 * player.driftCharge, 10, 5);
      ctx.fill();
    }
    // Bottom-left: minimap.
    const mapW = 210;
    const mapH = 150;
    panel(18, h - 168, mapW, mapH);
    const spanX = bounds.maxX - bounds.minX;
    const spanY = bounds.maxY - bounds.minY;
    const mapScale = Math.min((mapW - 24) / spanX, (mapH - 24) / spanY);
    const ox = 18 + 12 + (mapW - 24 - spanX * mapScale) / 2 - bounds.minX * mapScale;
    const oy = h - 168 + 12 + (mapH - 24 - spanY * mapScale) / 2 - bounds.minY * mapScale;
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = 7;
    ctx.beginPath();
    track.samples.forEach(([x, y], i) => {
      const sx = ox + x * mapScale;
      const sy = oy + y * mapScale;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = PALETTE.dirt;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ox + track.shortcutA.x * mapScale, oy + track.shortcutA.y * mapScale);
    ctx.lineTo(ox + track.shortcutB.x * mapScale, oy + track.shortcutB.y * mapScale);
    ctx.stroke();
    for (const kart of state.karts) {
      ctx.fillStyle = kart.isPlayer ? PALETTE.racingLine : kart.color;
      ctx.beginPath();
      ctx.arc(ox + kart.x * mapScale, oy + kart.y * mapScale, kart.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Speed bar, bottom centre.
    const speedRatio = Math.abs(player.speed) / 760;
    ctx.fillStyle = 'rgba(16,20,32,0.7)';
    roundRect(ctx, w / 2 - 110, h - 34, 220, 14, 7);
    ctx.fill();
    ctx.fillStyle = player.boostTimer > 0 ? PALETTE.boostFlame : '#7fe3ff';
    roundRect(ctx, w / 2 - 110, h - 34, 220 * Math.min(1, speedRatio), 14, 7);
    ctx.fill();
    text(`${Math.round(Math.abs(player.speed) * 0.36)} km/h`, w / 2, h - 44, 15, PALETTE.text, 'center', 'bold ');
  }

  function drawCountdown(state) {
    if (state.phase !== 'countdown') return;
    const n = Math.ceil(state.countdown);
    text(String(n), canvas.width / 2, canvas.height / 2 - 40, 150, PALETTE.racingLine, 'center', 'bold ');
    text('Get ready…', canvas.width / 2, canvas.height / 2 + 40, 28, PALETTE.text, 'center');
  }

  function drawTitle(state, bestMs) {
    panel(canvas.width / 2 - 330, 92, 660, 300);
    text('SUNSET SPRINT', canvas.width / 2, 178, 62, PALETTE.racingLine, 'center', 'bold ');
    text('a tiny kart racer', canvas.width / 2, 222, 26, PALETTE.text, 'center');
    text('3 laps · 6 racers · items, drift boosts and a dirt shortcut', canvas.width / 2, 268, 19, PALETTE.muted, 'center');
    text('↑ accelerate · ← → steer · SHIFT drift · SPACE use item · P pause', canvas.width / 2, 306, 18, PALETTE.muted, 'center');
    text('Start last on the grid. Fight through the field and cross first.', canvas.width / 2, 340, 19, PALETTE.text, 'center');
    if (bestMs) text(`Your best race: ${formatMs(bestMs)}`, canvas.width / 2, 372, 18, PALETTE.racingLine, 'center');
    text('Press SPACE or click to start', canvas.width / 2, 452, 26, PALETTE.racingLine, 'center', 'bold ');
  }

  function drawPaused() {
    panel(canvas.width / 2 - 240, canvas.height / 2 - 90, 480, 180);
    text('Paused', canvas.width / 2, canvas.height / 2 - 20, 44, PALETTE.text, 'center', 'bold ');
    text('Press P to keep racing', canvas.width / 2, canvas.height / 2 + 30, 22, PALETTE.muted, 'center');
  }

  function drawResults(state) {
    const playerResult = state.results.find((r) => r.player);
    const place = playerResult ? state.results.indexOf(playerResult) + 1 : state.playerPosition;
    panel(canvas.width / 2 - 330, 84, 660, 430);
    text(place === 1 ? 'YOU WIN!' : `You finished ${ordinal(place)}`, canvas.width / 2, 158, 52, place === 1 ? PALETTE.racingLine : PALETTE.text, 'center', 'bold ');
    text('Sunset Sprint — final standings', canvas.width / 2, 196, 20, PALETTE.muted, 'center');
    const rows = state.results.slice(0, 6);
    rows.forEach((row, i) => {
      const y = 240 + i * 36;
      text(`${i + 1}.`, canvas.width / 2 - 280, y, 22, PALETTE.muted, 'left', 'bold ');
      ctx.fillStyle = row.color;
      ctx.beginPath();
      ctx.arc(canvas.width / 2 - 246, y - 7, 8, 0, Math.PI * 2);
      ctx.fill();
      text(row.name + (row.player ? '  (you)' : ''), canvas.width / 2 - 228, y, 22, row.player ? PALETTE.racingLine : PALETTE.text, 'left', 'bold ');
      text(formatMs(row.ms), canvas.width / 2 + 280, y, 22, PALETTE.text, 'right');
    });
    if (state.results.length < 6) {
      text('The rest of the field is still racing…', canvas.width / 2, 240 + rows.length * 36, 18, PALETTE.muted, 'center');
    }
    text('Press SPACE to race again', canvas.width / 2, 478, 24, PALETTE.racingLine, 'center', 'bold ');
  }

  /** Paint one frame: the world, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, bestMs, time) {
    drawWorld(state, time);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, bestMs);
      return;
    }
    drawHud(state, bestMs);
    drawCountdown(state);
    if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawResults(state);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}

const ITEM_OIL_RADIUS_X = 26;
const ITEM_OIL_RADIUS_Y = 18;

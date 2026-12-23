// The circuit: a closed Catmull-Rom spline through the config waypoints, sampled into a
// dense centreline with cumulative arc length, plus the shortcut chord that cuts one corner.
// Every kart's race progress is its arc length `s` along the centreline (the shortcut maps
// linearly onto the lap stretch it bypasses), so positions and laps come from one number.

import { TRACK, TRACK_POINTS } from './config.js';

const SAMPLE_STEP = 10;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCentreline() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(4, Math.round(segLen / SAMPLE_STEP));
    for (let j = 0; j < steps; j += 1) samples.push(catmullRom(p0, p1, p2, p3, j / steps));
  }
  // Cumulative arc length per sample; the last sample joins back to the first.
  const s = [0];
  for (let i = 1; i < samples.length; i += 1) {
    s.push(s[i - 1] + Math.hypot(samples[i][0] - samples[i - 1][0], samples[i][1] - samples[i - 1][1]));
  }
  const length = s[s.length - 1] + Math.hypot(samples[0][0] - samples[samples.length - 1][0], samples[0][1] - samples[samples.length - 1][1]);
  return { samples, s, length };
}

export function createTrack() {
  const line = buildCentreline();
  const { samples, s, length } = line;
  const count = samples.length;
  const shortcutS0 = TRACK.shortcutStart * length;
  const shortcutS1 = TRACK.shortcutEnd * length;
  const shortcutA = pointAt(shortcutS0);
  const shortcutB = pointAt(shortcutS1);
  const shortcutLength = Math.hypot(shortcutB.x - shortcutA.x, shortcutB.y - shortcutA.y);

  /** Centreline point (with tangent angle) at arc length `s`, wrapping around the lap. */
  function pointAt(arc) {
    let wrapped = ((arc % length) + length) % length;
    let lo = 0;
    let hi = count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (s[mid] <= wrapped) lo = mid;
      else hi = mid - 1;
    }
    const i0 = lo;
    const i1 = (lo + 1) % count;
    const segLen = i1 === 0 ? length - s[i0] : s[i1] - s[i0];
    const t = segLen === 0 ? 0 : (wrapped - s[i0]) / segLen;
    const x = samples[i0][0] + (samples[i1][0] - samples[i0][0]) * t;
    const y = samples[i0][1] + (samples[i1][1] - samples[i0][1]) * t;
    return { x, y, angle: Math.atan2(samples[i1][1] - samples[i0][1], samples[i1][0] - samples[i0][0]) };
  }

  /**
   * Nearest road point to (x, y): the closest centreline sample, or the closest point on the
   * shortcut chord when that is nearer. Returns arc length `s`, signed distance off the
   * centreline `across` (positive = left of travel), road distance `dist`, and whether the
   * kart is on the shortcut.
   */
  function nearest(x, y, hintIndex = 0) {
    let best = { index: 0, distSq: Infinity };
    // Search a window around the last known sample first; fall back to the whole loop when
    // the hint is stale (a kart that spun, or a fresh lookup).
    const window = 240;
    const search = (from, to) => {
      for (let i = from; i < to; i += 1) {
        const idx = ((i % count) + count) % count;
        const dx = samples[idx][0] - x;
        const dy = samples[idx][1] - y;
        const d = dx * dx + dy * dy;
        if (d < best.distSq) best = { index: idx, distSq: d };
      }
    };
    search(hintIndex - window, hintIndex + window);
    if (best.distSq > 220 * 220) search(0, count);
    const i0 = best.index;
    const i1 = (i0 + 1) % count;
    // Refine along the segment for a smooth arc length.
    const ax = samples[i0][0];
    const ay = samples[i0][1];
    const bx = samples[i1][0] - ax;
    const by = samples[i1][1] - ay;
    const segLenSq = bx * bx + by * by;
    let t = segLenSq === 0 ? 0 : ((x - ax) * bx + (y - ay) * by) / segLenSq;
    t = Math.max(0, Math.min(1, t));
    const px = ax + bx * t;
    const py = ay + by * t;
    const segLen = i1 === 0 ? length - s[i0] : s[i1] - s[i0];
    let arc = s[i0] + segLen * t;
    let dist = Math.hypot(x - px, y - py);
    // Signed across: left of the direction of travel is positive.
    const tangentX = bx / (Math.hypot(bx, by) || 1);
    const tangentY = by / (Math.hypot(bx, by) || 1);
    let across = (x - px) * -tangentY + (y - py) * tangentX;
    let onShortcut = false;

    // The shortcut chord: a straight dirt strip from shortcutS0 to shortcutS1.
    const cx = shortcutB.x - shortcutA.x;
    const cy = shortcutB.y - shortcutA.y;
    const chordLenSq = cx * cx + cy * cy;
    let ct = chordLenSq === 0 ? 0 : ((x - shortcutA.x) * cx + (y - shortcutA.y) * cy) / chordLenSq;
    ct = Math.max(0, Math.min(1, ct));
    const qx = shortcutA.x + cx * ct;
    const qy = shortcutA.y + cy * ct;
    const chordDist = Math.hypot(x - qx, y - qy);
    if (chordDist < dist - 6) {
      dist = chordDist;
      arc = shortcutS0 + (shortcutS1 - shortcutS0) * ct;
      const cl = Math.hypot(cx, cy) || 1;
      across = (x - qx) * (-cy / cl) + (y - qy) * (cx / cl);
      onShortcut = true;
    }
    return { s: arc, dist, across, onShortcut, index: i0 };
  }

  /** World position of a point `across` px off the centreline at arc length `s`. */
  function placeAt(arc, across) {
    const p = pointAt(arc);
    return { x: p.x - Math.sin(p.angle) * across, y: p.y + Math.cos(p.angle) * across, angle: p.angle };
  }

  /** The track's bounding box, for the renderer's grass backdrop. */
  function bounds() {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of samples) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    return { minX: minX - 260, minY: minY - 260, maxX: maxX + 260, maxY: maxY + 260 };
  }

  return {
    length,
    samples,
    s,
    shortcutA,
    shortcutB,
    shortcutLength,
    shortcutS0,
    shortcutS1,
    pointAt,
    nearest,
    placeAt,
    bounds,
  };
}

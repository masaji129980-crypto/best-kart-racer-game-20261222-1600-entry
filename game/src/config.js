// Every tuning number and colour in one place. The world is a top-down kart circuit about
// 2600x1800 px; the renderer follows the player kart, so no rule below depends on the screen size.

export const STEP = 1 / 60;
export const LAPS_TO_WIN = 3;
export const RACER_COUNT = 6;

/** The circuit's centreline waypoints (closed loop, clockwise). Smoothed into a spline by track.js. */
export const TRACK_POINTS = [
  [420, 320], [950, 230], [1520, 250], [1980, 330], [2240, 580],
  [2210, 940], [1960, 1120], [2010, 1420], [1680, 1620], [1150, 1560],
  [720, 1660], [380, 1500], [260, 1120], [300, 720],
];

export const TRACK = {
  halfWidth: 78,
  racingLineWidth: 5,
  /** Where the shortcut chord starts and ends, as fractions of the lap length. */
  shortcutStart: 0.40,
  shortcutEnd: 0.53,
  /** Item boxes: fractions of the lap length, with a lateral offset each. */
  itemBoxes: [
    { at: 0.07, across: -34 }, { at: 0.17, across: 34 }, { at: 0.29, across: 0 },
    { at: 0.46, across: -34 }, { at: 0.58, across: 34 }, { at: 0.69, across: 0 },
    { at: 0.81, across: -34 }, { at: 0.92, across: 34 },
  ],
};

export const KART = {
  length: 46,
  width: 30,
  topSpeed: 540,
  accel: 420,
  brake: 620,
  reverseSpeed: 160,
  grip: 7.5,
  /** Steering rate (rad/s) at full lock and full speed; sharper when slow. */
  steerRate: 2.6,
  driftTurnBonus: 1.55,
  driftChargeSeconds: 0.9,
  boostSpeed: 760,
  boostSeconds: 1.6,
  spinSeconds: 1.15,
  offRoadTopSpeed: 230,
  offRoadAccel: 170,
};

export const AI = {
  lookAhead: 260,
  /** Rubber-banding: how much faster/slower than base pace an AI kart runs per 1000 px of gap. */
  rubberBandPerGap: 0.00012,
  maxRubberBand: 0.14,
  /** How close an AI kart gets before it lifts off the throttle. */
  followGap: 90,
};

export const ITEM = {
  boxRespawnSeconds: 6,
  oilLifeSeconds: 14,
  oilRadius: 26,
};

export const COUNTDOWN_SECONDS = 3;

export const PALETTE = {
  grassLight: '#5da24a',
  grassDark: '#548f43',
  grassPatch: '#6aa854',
  asphalt: '#3a3f4a',
  asphaltEdge: '#2c303a',
  curbRed: '#d94f3d',
  curbWhite: '#f2ede2',
  racingLine: '#ffd94d',
  dirt: '#b98a4e',
  dirtEdge: '#9a6f3c',
  startLine: '#f5f2e8',
  sky: '#1c2b4a',
  panel: 'rgba(16, 20, 32, 0.78)',
  panelEdge: '#ffd94d',
  text: '#f5f2e8',
  muted: '#b9c0cc',
  itemBox: '#7fe3ff',
  boostFlame: '#ff9a3d',
  oil: '#191410',
  shield: '#7fe3ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-sprint.best-ms';

/** The six racers. The player is "YOU" (Pip); the rest are AI rivals. */
export const RACERS = [
  { name: 'Pip', color: '#ffcf3d', helmet: '#e2483d', player: true },
  { name: 'Momo', color: '#4fc3f7', helmet: '#f2f2f2', player: false },
  { name: 'Kiko', color: '#81c784', helmet: '#7b4fd0', player: false },
  { name: 'Runa', color: '#ff8a65', helmet: '#2e7d32', player: false },
  { name: 'Bobo', color: '#ba68c8', helmet: '#fdd835', player: false },
  { name: 'Zed', color: '#90a4ae', helmet: '#111111', player: false },
];

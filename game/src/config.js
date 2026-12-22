// Every tuning number, colour and name in one place. The camera shows a 1280x720 logical
// window on a fixed world; the simulation runs at a fixed 1/60 s step whatever the display does.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds. */
export const STEP = 1 / 60;

export const RACE = {
  laps: 3,
  karts: 8,
  countdown: 3.2,
  itemRespawn: 4.5,
  slipstreamRange: 300,
};

/** Track geometry: control points of the closed loop (world pixels), travelled in order. */
export const TRACK = {
  name: 'Coco Cove Circuit',
  halfWidth: 84,
  kerbWidth: 14,
  control: [
    [600, 640], // 0: start/finish line on the west straight, heading north
    [600, 580],
    [792, 340],
    [1224, 244],
    [1704, 280],
    [2184, 220],
    [2604, 412],
    [2688, 772],
    [2568, 1144],
    [2232, 1306],
    [1992, 1300],
    [1776, 1240], // the Dip: a chicane in the south straight
    [1608, 1174],
    [1452, 1174],
    [1296, 1228],
    [1130, 1250],
    [900, 1210],
  ],
  /** A dirt lane cutting across the inside of the east bends; slower surface, shorter run. */
  shortcut: { from: [2230, 250], to: [2575, 1100], halfWidth: 50 },
  lake: { x: 1250, y: 780, rx: 200, ry: 130 },
  startLine: { x: 600, y: 640, angle: -Math.PI / 2 },
};

/** Placement of the three-wide item box rows, as fractions of one lap. */
export const ITEM_ROWS = [0.085, 0.2, 0.34, 0.5, 0.64, 0.79];
export const ITEM_LANES = [-50, 0, 50];

/** Kart handling. Speeds are world pixels per second. */
export const KART = {
  radius: 14,
  maxSpeed: 290,
  grassSpeed: 115,
  dirtSpeed: 210,
  accel: 215,
  brake: 420,
  reverseSpeed: 90,
  drag: 0.55,
  turnRate: 2.9,
  driftTurn: 1.4,
  driftGrip: 0.93,
  driftMinSpeed: 150,
  driftCharge: 0.42,
  miniBoost: 0.75,
  boostTime: 1.7,
  boostSpeed: 420,
  boostAccel: 520,
  spinTime: 1.15,
  spinInvuln: 2.3,
};

export const ITEMS = {
  turbo: { id: 'turbo', name: 'Fizz Turbo', colour: '#ff9d2e', blurb: 'Instant boost' },
  bolt: { id: 'bolt', name: 'Zap Bolt', colour: '#38d6ff', blurb: 'Homes in on the kart ahead' },
  slick: { id: 'slick', name: 'Slick Pod', colour: '#b06bff', blurb: 'Drop it behind you' },
};

/** Racers, in grid order (pole first). The player is the coral-red kart, slot 6. */
export const RACERS = [
  { name: 'COBALT', colour: '#2f7df6', trim: '#bfdcff', number: 5, skill: 0.93 },
  { name: 'MANGO', colour: '#ff8c1a', trim: '#ffe0b0', number: 7, skill: 0.94 },
  { name: 'LIME', colour: '#58c43b', trim: '#d7ffc6', number: 3, skill: 0.91 },
  { name: 'VIOLET', colour: '#9b5de5', trim: '#ecd9ff', number: 9, skill: 0.92 },
  { name: 'LEMON', colour: '#ffe14d', trim: '#fff7c2', number: 4, skill: 0.905 },
  { name: 'YOU', colour: '#e63946', trim: '#ffd0d0', number: 1, skill: 1, player: true },
  { name: 'AQUA', colour: '#19c6d6', trim: '#c7fdff', number: 8, skill: 0.895 },
  { name: 'ROSE', colour: '#ff5fa2', trim: '#ffe0ec', number: 2, skill: 0.88 },
];

export const PALETTE = {
  grass: '#4b9e4b',
  grassDark: '#3f8b42',
  grassLight: '#63b45a',
  sand: '#e5cf94',
  water: '#2f93c9',
  waterLight: '#63c3e8',
  asphalt: '#3c404c',
  asphaltLine: '#565b6b',
  kerbRed: '#e0413b',
  kerbWhite: '#f5f1e6',
  dirt: '#c99a55',
  dirtDark: '#a97c3f',
  tree: '#2c7a3e',
  treeLight: '#48a55a',
  trunk: '#7a5230',
  rock: '#8a8f99',
  ink: '#10141d',
  text: '#ffffff',
  muted: '#c7d0dd',
  gold: '#ffd23f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", "Trebuchet MS", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'coco-cove-kart.best';

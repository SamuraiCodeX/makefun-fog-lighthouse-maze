// Fog Lighthouse Maze — static configuration: canvas size, palette, level table.
// One job: every tunable number lives here so the other files never hard-code one.

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 800;

// Maze drawing area (left) and sidebar (right) in canvas pixels.
export const MAZE_AREA = { x: 24, y: 24, width: 832, height: 752 };
export const SIDEBAR = { x: 880, y: 24, width: 376, height: 752 };

// Palette: a night sea under a lighthouse — dark slate walls, warm sand floors,
// a hot amber lantern glow for the keeper and a gold beacon for the way out.
export const PALETTE = {
  page: '#0b1220',
  floorA: '#e8dcc3',
  floorB: '#ddcfb0',
  floorVisited: '#f2e7cd',
  wall: '#1d2b45',
  wallEdge: '#31456b',
  fog: '#8b93a7',
  fogPocket: '#7d6a9e',
  player: '#ffb703',
  playerGlow: 'rgba(255, 183, 3, 0.35)',
  exit: '#ffd60a',
  exitBeam: 'rgba(255, 214, 10, 0.28)',
  key: '#f4c20d',
  door: '#7a4a21',
  doorLock: '#ffd60a',
  minimapBack: '#101a2e',
  minimapWall: '#2c3d5e',
  minimapSeen: '#e8dcc3',
  minimapFog: '#1b2740',
  text: '#f4efe4',
  muted: '#9aa7bd',
  accent: '#ffb703',
  danger: '#ff6b6b',
  good: '#7ee787',
  panel: '#131f38',
  panelEdge: '#2c3d5e',
};

// One row per level: maze size in cells, fog-pocket traps, tunnel charges.
export const LEVELS = [
  { cols: 13, rows: 9, fogPockets: 0, tunnels: 1, name: 'Kabut Tipis' },
  { cols: 17, rows: 11, fogPockets: 2, tunnels: 1, name: 'Kabut Tebal' },
  { cols: 21, rows: 13, fogPockets: 3, tunnels: 1, name: 'Badai Kabut' },
  { cols: 25, rows: 15, fogPockets: 4, tunnels: 2, name: 'Malam Tanpa Bulan' },
  { cols: 29, rows: 17, fogPockets: 5, tunnels: 2, name: 'Menara Terkutuk' },
];

// Points: each level is worth this much before time, steps and wrong turns eat it.
export const SCORE = { levelBase: 1000, perSecond: 10, perStep: 2, perDeadEnd: 25 };

// A dead end costs this many extra seconds on the run clock.
export const DEAD_END_PENALTY_SECONDS = 5;

// Fog from a pocket hides the minimap around the keeper for this long.
export const FOG_BLIND_SECONDS = 15;
export const FOG_BLIND_RADIUS = 2;

// How long one step's slide animation lasts, in milliseconds.
export const STEP_ANIM_MS = 140;

// Fixed seeds for the staged screenshot scenes, so every capture matches.
export const SHOT_SEEDS = { start: 1201, play: 1202, tools: 1203, win: 1204 };

// Fog Lighthouse Maze — the glue: game loop, input, screens, timer.
// One job: own the game object, start runs, advance the clock, route keys and
// clicks to the keeper, and hand each frame to render.js. The rules live in
// player.js, the maze in maze.js, the pictures in render.js.

import { CANVAS_WIDTH, CANVAS_HEIGHT, LEVELS, SHOT_SEEDS } from './config.js';
import { generateMaze, runSeed } from './maze.js';
import {
  KEY_DIRECTIONS,
  facingOf,
  newRun,
  tryMove,
  updateSlide,
  useTunnel,
} from './player.js';
import { drawFrame, mazeCellAt, TUNNEL_BUTTON } from './render.js';
import { ensureAudio, playSound, toggleMute } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

/** Level definition for level `number` (1-based), growing past the table. */
export function levelDef(number) {
  const index = Math.min(number - 1, LEVELS.length - 1);
  const base = LEVELS[index];
  const extra = Math.max(0, number - LEVELS.length);
  return {
    cols: base.cols + extra * 2,
    rows: base.rows + extra * 2,
    fogPockets: base.fogPockets + extra,
    tunnels: base.tunnels,
    name: base.name,
  };
}

/** The one game object: the current run, the screen, and the facing. */
const game = {
  levels: LEVELS,
  levelNumber: 1,
  run: null,
  screen: 'title',
  facing: { dx: 1, dy: 0 },
  staged: null,
};

/** Start (or restart) a level with a fresh seeded maze. */
function startLevel(number, seed) {
  const level = levelDef(number);
  const maze = generateMaze(level, seed ?? runSeed());
  game.levelNumber = number;
  game.run = newRun(maze, level, number);
  game.screen = 'title';
  game.facing = { dx: 1, dy: 0 };
}

/** Begin play from the title screen. */
function beginPlay() {
  ensureAudio();
  game.screen = 'play';
  game.run.started = true;
}

/** Move to the next level after a clear, keeping the run's score in view. */
function nextLevel() {
  startLevel(game.levelNumber + 1);
  game.screen = 'play';
  game.run.started = true;
}

/** One movement key: face that way, then try to step there. */
function pressDirection(dir, nowSeconds) {
  game.facing = dir;
  const event = tryMove(game.run, dir, nowSeconds);
  if (event === 'step' || event === 'key' || event === 'door-open' || event === 'exit') {
    playSound(event === 'exit' ? 'exit' : event === 'key' ? 'key' : event === 'door-open' ? 'door-open' : 'step');
  } else if (event === 'door-locked') {
    playSound('door-locked');
  } else if (event === 'blocked') {
    playSound('blocked');
  }
  if (game.run.finished && game.screen === 'play') {
    game.screen = 'clear';
    playSound('exit');
  }
}

window.addEventListener('keydown', (event) => {
  const nowSeconds = performance.now() / 1000;
  if (game.staged) return;
  ensureAudio();
  if (event.code === 'Enter' || event.code === 'Space') {
    if (game.screen === 'title') beginPlay();
    else if (game.screen === 'clear') nextLevel();
    event.preventDefault();
    return;
  }
  if (game.screen !== 'play') return;
  const dir = KEY_DIRECTIONS[event.code];
  if (dir) {
    pressDirection(dir, nowSeconds);
    event.preventDefault();
    return;
  }
  if (event.code === 'KeyT') {
    if (useTunnel(game.run, game.facing, nowSeconds)) playSound('door-open');
    event.preventDefault();
  } else if (event.code === 'KeyR') {
    startLevel(game.levelNumber);
    beginPlay();
  } else if (event.code === 'KeyM') {
    toggleMute();
  }
});

canvas.addEventListener('click', (event) => {
  const nowSeconds = performance.now() / 1000;
  if (game.staged) return;
  ensureAudio();
  const rect = canvas.getBoundingClientRect();
  const px = ((event.clientX - rect.left) / rect.width) * CANVAS_WIDTH;
  const py = ((event.clientY - rect.top) / rect.height) * CANVAS_HEIGHT;
  if (game.screen === 'title') {
    beginPlay();
    return;
  }
  if (game.screen === 'clear') {
    nextLevel();
    return;
  }
  if (
    px >= TUNNEL_BUTTON.x &&
    px <= TUNNEL_BUTTON.x + TUNNEL_BUTTON.width &&
    py >= TUNNEL_BUTTON.y &&
    py <= TUNNEL_BUTTON.y + TUNNEL_BUTTON.height
  ) {
    if (useTunnel(game.run, game.facing, nowSeconds)) playSound('door-open');
    return;
  }
  const cell = mazeCellAt(game.run.maze, px, py);
  if (cell === null) return;
  const dx = cell.x - game.run.player.x;
  const dy = cell.y - game.run.player.y;
  if (Math.abs(dx) + Math.abs(dy) !== 1) return;
  const dir = { dx, dy };
  game.facing = dir;
  pressDirection(dir, nowSeconds);
});

/** The frame loop: advance the clock and the slide, then draw. */
let lastTimestamp = null;
function frame(timestamp) {
  const nowSeconds = timestamp / 1000;
  if (lastTimestamp !== null && game.screen === 'play' && !game.staged) {
    const delta = Math.min(0.1, (timestamp - lastTimestamp) / 1000);
    if (game.run.started && !game.run.finished) game.run.elapsedSeconds += delta;
  }
  lastTimestamp = timestamp;
  updateSlide(game.run, nowSeconds);
  game.facing = game.run.slide !== null ? facingOf(game.run) : game.facing;
  drawFrame(ctx, game.run, game.screen, game.staged ? 1000 : nowSeconds);
  requestAnimationFrame(frame);
}

// Boot: a staged screenshot scene (?shot=start|play|tools|win), or a live game.
// With ?export=1 the staged frame is also downloaded as a JPEG of the canvas:
// a real render of this game's own code, for the entry's screenshots.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot !== null) {
  startLevel(1, Number(params.get('seed')) || SHOT_SEEDS[shot] || SHOT_SEEDS.start);
  game.staged = shot;
  stageShot(game, shot);
  if (params.has('export')) {
    setTimeout(() => {
      canvas.toBlob((blob) => {
        if (blob === null) return;
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `fog-maze-${shot}.jpg`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      }, 'image/jpeg', 0.88);
    }, 1500);
  }
} else {
  startLevel(1);
}
requestAnimationFrame(frame);

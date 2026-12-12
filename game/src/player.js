// Fog Lighthouse Maze — the keeper: position, steps, keys, tunnels, score.
// One job: everything about a run's state and what one move does to it.
// Rendering lives in render.js, maze building in maze.js.

import {
  DIRECTIONS,
  cellKey,
  crossesDoor,
  openNeighbours,
  openSides,
  shortestPathAvoiding,
} from './maze.js';
import {
  DEAD_END_PENALTY_SECONDS,
  FOG_BLIND_RADIUS,
  FOG_BLIND_SECONDS,
  SCORE,
  STEP_ANIM_MS,
} from './config.js';

/** Fresh run state for a level built by generateMaze. */
export function newRun(maze, level, levelNumber) {
  return {
    maze,
    level,
    levelNumber,
    player: { x: maze.start.x, y: maze.start.y },
    // Smooth-slide animation: from-cell, to-cell and progress 0..1.
    slide: null,
    steps: 0,
    keys: 0,
    keyTaken: false,
    tunnels: level.tunnels,
    deadEnds: 0,
    fogHits: 0,
    elapsedSeconds: 0,
    started: false,
    finished: false,
    visited: new Set([cellKey(maze.start.x, maze.start.y)]),
    // cellKey -> epoch seconds until which the minimap hides this cell again.
    foggedUntil: new Map(),
    message: '',
    messageUntil: 0,
    score: 0,
  };
}

/** The keeper's current cell, counting a slide as its destination. */
export function playerCell(run) {
  if (run.slide !== null) return run.slide.to;
  return run.player;
}

/** Wall bit between two adjacent cells, from the maze's wall table. */
function wallBetween(maze, from, dir) {
  const full = directionFor(dir.dx, dir.dy) ?? dir;
  return (maze.walls[from.y][from.x] & full.wall) !== 0;
}

/** The DIRECTIONS entry for a step (dx, dy), so plain {dx, dy} also works. */
export function directionFor(dx, dy) {
  return DIRECTIONS.find((candidate) => candidate.dx === dx && candidate.dy === dy) ?? null;
}

/**
 * Try to walk one cell in `dir`. Returns an event name for the sound and toast:
 * 'step', 'blocked', 'door-locked', 'door-open', 'key', 'exit' or 'fog'.
 * A slide is started instead of teleporting, so movement reads as a walk.
 */
export function tryMove(run, dir, nowSeconds) {
  if (run.finished || run.slide !== null) return 'blocked';
  const from = run.player;
  const to = { x: from.x + dir.dx, y: from.y + dir.dy };
  if (to.x < 0 || to.x >= run.maze.cols || to.y < 0 || to.y >= run.maze.rows) {
    return 'blocked';
  }
  if (crossesDoor(from, dir, run.maze.door)) {
    if (run.keys > 0) {
      run.keys -= 1;
      run.maze.door.open = true;
      say(run, 'Pintu terkunci terbuka! Kunci terpakai.', nowSeconds);
      startSlide(run, from, to, nowSeconds);
      return 'door-open';
    }
    say(run, 'Pintu terkunci — cari kunci emas dulu!', nowSeconds);
    return 'door-locked';
  }
  if (wallBetween(run.maze, from, dir)) return 'blocked';
  startSlide(run, from, to, nowSeconds);
  return 'step';
}

/** Begin the slide animation and apply everything arriving in a cell does. */
function startSlide(run, from, to, nowSeconds) {
  run.slide = { from: { ...from }, to: { ...to }, startedAt: nowSeconds };
  run.player = { ...to };
  run.steps += 1;
  run.visited.add(cellKey(to.x, to.y));
  if (!run.started) run.started = true;

  const maze = run.maze;
  if (to.x === maze.key.x && to.y === maze.key.y && !run.keyTaken) {
    run.keys += 1;
    run.keyTaken = true;
    say(run, 'Kunci emas didapat! Pintu terkunci kini bisa dibuka.', nowSeconds);
  } else if (to.x === maze.exit.x && to.y === maze.exit.y) {
    run.finished = true;
    run.score = scoreRun(run);
    say(run, 'Jalan keluar ditemukan!', nowSeconds);
  } else if (openSides(maze.walls, to) === 1 && !(to.x === maze.start.x && to.y === maze.start.y)) {
    run.deadEnds += 1;
    run.elapsedSeconds += DEAD_END_PENALTY_SECONDS;
    say(run, `Jalan buntu! +${DEAD_END_PENALTY_SECONDS} detik.`, nowSeconds);
  }
  const pocket = maze.pockets.find((cell) => cell.x === to.x && cell.y === to.y);
  if (pocket) {
    run.fogHits += 1;
    fogMinimapAround(run, to, nowSeconds);
    say(run, 'Kabut tebal! Peta di sekitarmu gelap sesaat.', nowSeconds);
  }
}

/**
 * Blast a tunnel through the wall in front of the keeper. One charge per use,
 * and it only works where a wall actually stands. Returns true when it fired.
 */
export function useTunnel(run, dir, nowSeconds) {
  if (run.finished || run.slide !== null) return false;
  const full = directionFor(dir.dx, dir.dy);
  if (full === null) return false;
  dir = full;
  if (run.tunnels <= 0) {
    say(run, 'Terowongan sudah habis untuk level ini.', nowSeconds);
    return false;
  }
  const from = run.player;
  const to = { x: from.x + dir.dx, y: from.y + dir.dy };
  if (to.x < 0 || to.x >= run.maze.cols || to.y < 0 || to.y >= run.maze.rows) return false;
  if (crossesDoor(from, dir, run.maze.door)) {
    say(run, 'Pintu terkunci tidak bisa diterobos — pakai kunci.', nowSeconds);
    return false;
  }
  if (!wallBetween(run.maze, from, dir)) {
    say(run, 'Tidak ada dinding di arah itu.', nowSeconds);
    return false;
  }
  run.maze.walls[from.y][from.x] &= ~dir.wall;
  run.maze.walls[to.y][to.x] &= ~dir.opposite;
  run.tunnels -= 1;
  say(run, 'Terowongan dibuka! Satu dinding runtuh.', nowSeconds);
  return true;
}

/** The keeper's facing: the last direction moved, default east. */
export function facingOf(run) {
  if (run.slide !== null) {
    const slide = run.slide;
    return (
      directionFor(slide.to.x - slide.from.x, slide.to.y - slide.from.y) ?? { dx: 1, dy: 0 }
    );
  }
  return { dx: 1, dy: 0 };
}

/** Hide the minimap cells around `cell` for FOG_BLIND_SECONDS. */
function fogMinimapAround(run, cell, nowSeconds) {
  for (let y = cell.y - FOG_BLIND_RADIUS; y <= cell.y + FOG_BLIND_RADIUS; y += 1) {
    for (let x = cell.x - FOG_BLIND_RADIUS; x <= cell.x + FOG_BLIND_RADIUS; x += 1) {
      if (x < 0 || x >= run.maze.cols || y < 0 || y >= run.maze.rows) continue;
      const distance = Math.abs(x - cell.x) + Math.abs(y - cell.y);
      if (distance > FOG_BLIND_RADIUS) continue;
      run.foggedUntil.set(cellKey(x, y), nowSeconds + FOG_BLIND_SECONDS);
    }
  }
}

/** True when the minimap should hide this cell right now. */
export function isFogged(run, x, y, nowSeconds) {
  const until = run.foggedUntil.get(cellKey(x, y));
  return until !== undefined && until > nowSeconds;
}

/** Show a short message in the sidebar until `nowSeconds + 4`. */
export function say(run, text, nowSeconds) {
  run.message = text;
  run.messageUntil = nowSeconds + 4;
}

/** The run's score: level value minus time, steps and wrong turns. */
export function scoreRun(run) {
  const raw =
    SCORE.levelBase * run.levelNumber -
    Math.floor(run.elapsedSeconds) * SCORE.perSecond -
    run.steps * SCORE.perStep -
    run.deadEnds * SCORE.perDeadEnd;
  return Math.max(0, raw);
}

/** Advance the slide animation; call every frame with the clock in seconds. */
export function updateSlide(run, nowSeconds) {
  if (run.slide === null) return;
  const elapsedMs = (nowSeconds - run.slide.startedAt) * 1000;
  if (elapsedMs >= STEP_ANIM_MS) run.slide = null;
}

/** Slide progress 0..1 for rendering, from the clock in seconds. */
export function slideProgress(run, nowSeconds) {
  if (run.slide === null) return 1;
  return Math.min(1, ((nowSeconds - run.slide.startedAt) * 1000) / STEP_ANIM_MS);
}

/**
 * A fresh autopilot: the shortest route from the keeper to a target cell,
 * never through a locked door the keeper cannot open yet.
 */
export function routeTo(run, target) {
  const blocked = run.keys > 0 ? null : { from: run.maze.door.from, to: run.maze.door.to };
  return shortestPathAvoiding(
    run.maze.walls,
    run.maze.cols,
    run.maze.rows,
    run.player,
    target,
    blocked,
  );
}

/** The four directions as key names, for input handling. */
export const KEY_DIRECTIONS = {
  ArrowUp: DIRECTIONS[0],
  KeyW: DIRECTIONS[0],
  ArrowRight: DIRECTIONS[1],
  KeyD: DIRECTIONS[1],
  ArrowDown: DIRECTIONS[2],
  KeyS: DIRECTIONS[2],
  ArrowLeft: DIRECTIONS[3],
  KeyA: DIRECTIONS[3],
};

/** Neighbour cells the keeper can step into right now (used by click-to-move). */
export function steppableNeighbours(run) {
  return openNeighbours(run.maze.walls, run.maze.cols, run.maze.rows, run.player).filter(
    (cell) => !crossesDoor(run.player, cell.dir, run.maze.door) || run.keys > 0,
  );
}

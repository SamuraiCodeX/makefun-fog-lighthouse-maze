// Fog Lighthouse Maze — staged screenshot scenes.
// One job: put the real game into the four moments the screenshots show,
// by playing its own rules forward with an autopilot. Same seed, same frame:
// the scenes are deterministic, and the picture is what a short game really
// looks like — never a mock-up drawn beside the game.

import { SHOT_SEEDS } from './config.js';
import { generateMaze, shortestPathAvoiding, DIRECTIONS } from './maze.js';
import { newRun, say, tryMove } from './player.js';

/** The four staged moments, in the order the screenshots show them. */
export const SHOT_NAMES = ['start', 'play', 'tools', 'win'];

/** The fixed clock each scene renders under, so the exit glow never flickers. */
const SCENE_CLOCK = 1000;

/**
 * Stage `game` (the object main.js owns: { run, screen, ... }) into the named
 * scene and return the screen to render. The game is always level 1, built
 * from the scene's fixed seed.
 */
export function stageShot(game, name) {
  const seed = SHOT_SEEDS[name] ?? SHOT_SEEDS.start;
  game.levelNumber = 1;
  game.run = newRun(generateMaze(game.levels[0], seed), game.levels[0], 1);
  game.run.started = true;
  const run = game.run;

  if (name === 'start') {
    // Cover frame: the maze in full view, keeper at the start, minimap still
    // dark, clock at zero — no overlay hiding the maze.
    game.screen = 'play';
    run.elapsedSeconds = 0;
    return game.screen;
  }
  game.screen = 'play';

  if (name === 'play') {
    // Walk toward the key, then the exit, and stop mid-route: the minimap is
    // half full, the keeper is far from home, the key still ahead.
    const toKey = routeLength(run, run.maze.key);
    const toExit = routeLength(run, run.maze.exit);
    const total = toKey + toExit;
    walkToward(run, run.maze.key, Math.floor(total * 0.45));
    run.elapsedSeconds = 47;
    say(run, 'Kunci emas ada di ujung sana — peta terus terisi.', SCENE_CLOCK);
    return game.screen;
  }

  if (name === 'tools') {
    // Fetch the key, march to the locked door and open it: the tools moment.
    walkToward(run, run.maze.key, 999);
    walkToward(run, run.maze.door.to, 999);
    walkToward(run, run.maze.exit, 2);
    run.elapsedSeconds = 68;
    return game.screen;
  }

  // Win: play the whole route to the exit and show the run's summary.
  walkToward(run, run.maze.key, 999);
  walkToward(run, run.maze.exit, 999);
  run.elapsedSeconds = 96;
  game.screen = run.finished ? 'clear' : 'play';
  return game.screen;
}

/** How many steps the shortest safe route to `target` takes right now. */
function routeLength(run, target) {
  const route = safeRoute(run, target);
  return Math.max(0, route.length - 1);
}

/** Shortest route to `target` that never crosses a locked door we cannot open. */
function safeRoute(run, target) {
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

/**
 * Walk up to `maxSteps` along the safe route to `target`, using the real
 * tryMove so keys, doors, dead ends and fog all behave as in a real game.
 * Each step is finished instantly (no slide animation) for staging.
 */
function walkToward(run, target, maxSteps) {
  let walked = 0;
  while (walked < maxSteps) {
    if (run.finished) return;
    const route = safeRoute(run, target);
    if (route.length < 2) return;
    const next = route[1];
    const dir = DIRECTIONS.find(
      (candidate) => run.player.x + candidate.dx === next.x && run.player.y + candidate.dy === next.y,
    );
    if (!dir) return;
    const event = tryMove(run, dir, SCENE_CLOCK);
    run.slide = null;
    if (event === 'blocked' || event === 'door-locked') return;
    walked += 1;
  }
}

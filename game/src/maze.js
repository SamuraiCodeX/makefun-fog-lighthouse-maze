// Fog Lighthouse Maze — maze generation and route solving.
// One job: build a solvable maze for a level, place its key, locked door and fog
// pockets, and answer "how do I get from here to there" with a shortest path.

import { makeRng, randomInt, shuffle } from './random.js';

// Wall bits: a cell's walls are a bitmask of these four directions.
export const NORTH = 1;
export const EAST = 2;
export const SOUTH = 4;
export const WEST = 8;
export const DIRECTIONS = [
  { dx: 0, dy: -1, wall: NORTH, opposite: SOUTH },
  { dx: 1, dy: 0, wall: EAST, opposite: WEST },
  { dx: 0, dy: 1, wall: SOUTH, opposite: NORTH },
  { dx: -1, dy: 0, wall: WEST, opposite: EAST },
];

/** Key of a cell for sets and maps: "x,y". */
export function cellKey(x, y) {
  return `${x},${y}`;
}

/**
 * Generate one maze: a perfect maze (exactly one route between any two cells)
 * carved by a seeded depth-first walk, then a key, a locked door on the way
 * out, and fog pockets off the main route.
 */
export function generateMaze(level, seed) {
  const rng = makeRng(seed);
  const { cols, rows, fogPockets } = level;
  const walls = [];
  for (let y = 0; y < rows; y += 1) {
    walls.push(new Array(cols).fill(NORTH | EAST | SOUTH | WEST));
  }

  // Recursive backtracker, iterative so deep mazes never blow the stack.
  const seen = [];
  for (let y = 0; y < rows; y += 1) seen.push(new Array(cols).fill(false));
  const stack = [{ x: 0, y: 0 }];
  seen[0][0] = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = shuffle(
      rng,
      DIRECTIONS.filter((dir) => {
        const nx = current.x + dir.dx;
        const ny = current.y + dir.dy;
        return nx >= 0 && nx < cols && ny >= 0 && ny < rows && !seen[ny][nx];
      }),
    );
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[0];
    const nx = current.x + dir.dx;
    const ny = current.y + dir.dy;
    walls[current.y][current.x] &= ~dir.wall;
    walls[ny][nx] &= ~dir.opposite;
    seen[ny][nx] = true;
    stack.push({ x: nx, y: ny });
  }

  const start = { x: 0, y: 0 };
  const exit = { x: cols - 1, y: rows - 1 };
  const solution = shortestPath(walls, cols, rows, start, exit);

  // The locked door sits on the way out, about two thirds along the solution.
  const doorAt = Math.floor(solution.length * 0.62);
  const doorFrom = solution[doorAt];
  const doorTo = solution[doorAt + 1];
  const door = { from: doorFrom, to: doorTo, open: false };

  // The key hides in a dead end reachable without crossing the door.
  const key = placeKey(walls, cols, rows, start, solution, doorAt);

  // Fog pockets sit off the main route, never on the key or the exit.
  const pockets = placeFogPockets(rng, walls, cols, rows, solution, key, exit, fogPockets);

  return { cols, rows, walls, start, exit, solution, door, key, pockets };
}

/** Breadth-first shortest path of cells from `from` to `to`, door treated open. */
export function shortestPath(walls, cols, rows, from, to) {
  return shortestPathAvoiding(walls, cols, rows, from, to, null);
}

/**
 * Breadth-first shortest path that never crosses `blockedEdge`
 * ({from, to} cell pair) — used to prove the key is reachable while the door
 * is still locked.
 */
export function shortestPathAvoiding(walls, cols, rows, from, to, blockedEdge) {
  const previous = new Map();
  const queue = [from];
  previous.set(cellKey(from.x, from.y), null);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current.x === to.x && current.y === to.y) break;
    for (const next of openNeighbours(walls, cols, rows, current)) {
      if (blockedEdge && crossesEdge(current, next.dir, blockedEdge)) continue;
      const key = cellKey(next.x, next.y);
      if (previous.has(key)) continue;
      previous.set(key, current);
      queue.push({ x: next.x, y: next.y });
    }
  }
  const path = [];
  let cursor = { x: to.x, y: to.y };
  while (cursor !== null) {
    path.unshift(cursor);
    cursor = previous.get(cellKey(cursor.x, cursor.y)) ?? null;
  }
  return path;
}

/** Neighbour cells reachable from `cell` without crossing a wall. */
export function openNeighbours(walls, cols, rows, cell) {
  const found = [];
  for (const dir of DIRECTIONS) {
    if (walls[cell.y][cell.x] & dir.wall) continue;
    const nx = cell.x + dir.dx;
    const ny = cell.y + dir.dy;
    if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
    found.push({ x: nx, y: ny, dir });
  }
  return found;
}

/** True when the step from `cell` along `dir` crosses the given door edge. */
function crossesEdge(cell, dir, edge) {
  const a = cellKey(cell.x, cell.y);
  const b = cellKey(cell.x + dir.dx, cell.y + dir.dy);
  return (
    (a === cellKey(edge.from.x, edge.from.y) && b === cellKey(edge.to.x, edge.to.y)) ||
    (a === cellKey(edge.to.x, edge.to.y) && b === cellKey(edge.from.x, edge.from.y))
  );
}

/** True when the step from `cell` along `dir` crosses the maze's locked door. */
export function crossesDoor(cell, dir, door) {
  if (!door || door.open) return false;
  return crossesEdge(cell, dir, door);
}

/** Count the open sides of a cell: 1 means it is a dead end. */
export function openSides(walls, cell) {
  let count = 0;
  for (const dir of DIRECTIONS) {
    if (!(walls[cell.y][cell.x] & dir.wall)) count += 1;
  }
  return count;
}

/** Pick the key cell: the farthest dead end the keeper can reach before the door. */
function placeKey(walls, cols, rows, start, solution, doorAt) {
  const doorEdge = { from: solution[doorAt], to: solution[doorAt + 1] };
  let best = null;
  let bestDistance = -1;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const cell = { x, y };
      if (openSides(walls, cell) !== 1) continue;
      if ((x === start.x && y === start.y) || (x === cols - 1 && y === rows - 1)) continue;
      const route = shortestPathAvoiding(walls, cols, rows, start, cell, doorEdge);
      if (route.length <= 1) continue;
      if (route.length > bestDistance) {
        bestDistance = route.length;
        best = cell;
      }
    }
  }
  if (best !== null) return best;
  // No dead end before the door: hide the key on the route, just before it.
  return solution[Math.max(1, doorAt - 2)];
}

/** Scatter fog pockets on cells off the solution, away from key and exit. */
function placeFogPockets(rng, walls, cols, rows, solution, key, exit, count) {
  const onSolution = new Set(solution.map((cell) => cellKey(cell.x, cell.y)));
  const candidates = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (onSolution.has(cellKey(x, y))) continue;
      if (x === key.x && y === key.y) continue;
      if (x === exit.x && y === exit.y) continue;
      if (openSides(walls, { x, y }) === 1) continue;
      candidates.push({ x, y });
    }
  }
  shuffle(rng, candidates);
  const pockets = [];
  for (let index = 0; index < count && index < candidates.length; index += 1) {
    pockets.push(candidates[index]);
  }
  return pockets;
}

/** A fresh run seed: different every real game, fixed for staged screenshots. */
export function runSeed() {
  return (Date.now() % 2147483647) + randomInt(makeRng(Date.now() % 65536), 0, 999);
}

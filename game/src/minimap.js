// Fog Lighthouse Maze — the minimap that fills as the keeper walks.
// One job: draw the small map in the sidebar from the run's visited cells,
// hiding what the keeper has not seen yet (and what fog just hid again).

import { cellKey } from './maze.js';
import { PALETTE } from './config.js';
import { isFogged } from './player.js';

/**
 * Draw the minimap into `ctx` inside rectangle `rect`.
 * Seen cells glow warm, unseen cells stay dark, the exit is a gold dot,
 * the keeper is a bright dot with a ring. `nowSeconds` drives fog timing.
 */
export function drawMinimap(ctx, run, rect, nowSeconds) {
  const maze = run.maze;
  const cell = Math.floor(Math.min(rect.width / maze.cols, rect.height / maze.rows));
  const width = cell * maze.cols;
  const height = cell * maze.rows;
  const originX = rect.x + Math.floor((rect.width - width) / 2);
  const originY = rect.y + Math.floor((rect.height - height) / 2);

  ctx.save();
  ctx.fillStyle = PALETTE.minimapBack;
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height);

  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const px = originX + x * cell;
      const py = originY + y * cell;
      const seen = run.visited.has(cellKey(x, y)) && !isFogged(run, x, y, nowSeconds);
      ctx.fillStyle = seen ? PALETTE.minimapSeen : PALETTE.minimapFog;
      ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
      if (!seen) continue;
      ctx.strokeStyle = PALETTE.minimapWall;
      ctx.lineWidth = 1;
      if (maze.walls[y][x] & 1) line(ctx, px, py, px + cell, py);
      if (maze.walls[y][x] & 2) line(ctx, px + cell, py, px + cell, py + cell);
      if (maze.walls[y][x] & 4) line(ctx, px, py + cell, px + cell, py + cell);
      if (maze.walls[y][x] & 8) line(ctx, px, py, px, py + cell);
    }
  }

  // The way out is always marked: a gold dot even before the keeper sees it.
  const exitX = originX + maze.exit.x * cell + cell / 2;
  const exitY = originY + maze.exit.y * cell + cell / 2;
  ctx.fillStyle = PALETTE.exit;
  ctx.beginPath();
  ctx.arc(exitX, exitY, Math.max(3, cell * 0.32), 0, Math.PI * 2);
  ctx.fill();

  // The key, once its cell has been seen, shows as a small gold square.
  if (run.visited.has(cellKey(maze.key.x, maze.key.y)) && !run.keyTaken) {
    const keyX = originX + maze.key.x * cell + cell / 2;
    const keyY = originY + maze.key.y * cell + cell / 2;
    ctx.fillStyle = PALETTE.key;
    ctx.fillRect(keyX - 2, keyY - 2, 4, 4);
  }

  // The keeper: a bright dot with a ring, always on top.
  const player = run.player;
  const playerX = originX + player.x * cell + cell / 2;
  const playerY = originY + player.y * cell + cell / 2;
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(playerX, playerY, Math.max(3, cell * 0.3), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(playerX, playerY, Math.max(5, cell * 0.45), 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

/** How much of the maze the keeper has seen, as a 0..1 fraction. */
export function exploredFraction(run) {
  return run.visited.size / (run.maze.cols * run.maze.rows);
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

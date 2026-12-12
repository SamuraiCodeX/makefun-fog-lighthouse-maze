// Fog Lighthouse Maze — everything the eye sees, on one canvas.
// One job: draw the maze, the keeper, the key, the door, the exit, the fog,
// the sidebar HUD with its minimap, and the title / level-clear overlays.

import { CANVAS_WIDTH, CANVAS_HEIGHT, MAZE_AREA, SIDEBAR, PALETTE } from './config.js';
import { cellKey } from './maze.js';
import { drawMinimap, exploredFraction } from './minimap.js';
import { isFogged, playerCell, slideProgress } from './player.js';

// Sidebar rectangles, shared with main.js for click handling.
export const TUNNEL_BUTTON = { x: SIDEBAR.x, y: 556, width: SIDEBAR.width, height: 44 };
export const MINIMAP_RECT = { x: SIDEBAR.x, y: 262, width: SIDEBAR.width, height: 240 };

/** Pixel geometry of the maze on the canvas for this level. */
export function mazeGeometry(maze) {
  const cell = Math.floor(Math.min(MAZE_AREA.width / maze.cols, MAZE_AREA.height / maze.rows));
  const width = cell * maze.cols;
  const height = cell * maze.rows;
  return {
    cell,
    originX: MAZE_AREA.x + Math.floor((MAZE_AREA.width - width) / 2),
    originY: MAZE_AREA.y + Math.floor((MAZE_AREA.height - height) / 2),
  };
}

/** Which maze cell (if any) sits under canvas point (px, py). */
export function mazeCellAt(maze, px, py) {
  const geo = mazeGeometry(maze);
  const x = Math.floor((px - geo.originX) / geo.cell);
  const y = Math.floor((py - geo.originY) / geo.cell);
  if (x < 0 || x >= maze.cols || y < 0 || y >= maze.rows) return null;
  return { x, y };
}

/** Draw a whole frame: maze on the left, HUD on the right, overlay if any. */
export function drawFrame(ctx, run, screen, nowSeconds) {
  ctx.fillStyle = PALETTE.page;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  drawMaze(ctx, run, nowSeconds);
  drawSidebar(ctx, run, nowSeconds);
  if (screen === 'title') drawTitleOverlay(ctx, run);
  if (screen === 'clear') drawClearOverlay(ctx, run);
}

/** The maze itself: floors, walls, key, locked door, fog, exit, keeper. */
function drawMaze(ctx, run, nowSeconds) {
  const maze = run.maze;
  const geo = mazeGeometry(maze);
  const { cell, originX, originY } = geo;

  // Floor: a warm checker, brighter where the keeper has already walked.
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const seen = run.visited.has(cellKey(x, y));
      ctx.fillStyle = seen ? PALETTE.floorVisited : (x + y) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB;
      ctx.fillRect(originX + x * cell, originY + y * cell, cell, cell);
    }
  }

  drawFogPockets(ctx, run, geo);
  drawExit(ctx, run, geo, nowSeconds);
  drawKey(ctx, run, geo);
  drawDoor(ctx, run, geo);
  drawStartMarker(ctx, run, geo);
  drawWalls(ctx, run, geo);
  drawPlayer(ctx, run, geo, nowSeconds);
}

/** Thick slate walls along every closed edge, with a lighter top edge. */
function drawWalls(ctx, run, geo) {
  const maze = run.maze;
  const { cell, originX, originY } = geo;
  ctx.lineCap = 'round';
  ctx.strokeStyle = PALETTE.wall;
  ctx.lineWidth = Math.max(4, cell * 0.16);
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const px = originX + x * cell;
      const py = originY + y * cell;
      const walls = maze.walls[y][x];
      if (walls & 1) wallLine(ctx, px, py, px + cell, py);
      if (walls & 2) wallLine(ctx, px + cell, py, px + cell, py + cell);
      if (walls & 4) wallLine(ctx, px, py + cell, px + cell, py + cell);
      if (walls & 8) wallLine(ctx, px, py, px, py + cell);
    }
  }
  // Outer frame, so the maze reads as one walled garden.
  ctx.strokeStyle = PALETTE.wallEdge;
  ctx.lineWidth = 3;
  ctx.strokeRect(originX - 2, originY - 2, cell * maze.cols + 4, cell * maze.rows + 4);
}

function wallLine(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** The way out: a gold gate with a beam of light and a pulsing glow. */
function drawExit(ctx, run, geo, nowSeconds) {
  const maze = run.maze;
  const { cell, originX, originY } = geo;
  const cx = originX + maze.exit.x * cell + cell / 2;
  const cy = originY + maze.exit.y * cell + cell / 2;
  const pulse = 0.22 + 0.08 * Math.sin(nowSeconds * 3);

  const beam = ctx.createLinearGradient(cx, cy - cell * 2.2, cx, cy);
  beam.addColorStop(0, 'rgba(255, 214, 10, 0)');
  beam.addColorStop(1, PALETTE.exitBeam);
  ctx.fillStyle = beam;
  ctx.fillRect(cx - cell * 0.45, cy - cell * 2.2, cell * 0.9, cell * 2.2);

  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 1.1);
  glow.addColorStop(0, `rgba(255, 214, 10, ${pulse + 0.25})`);
  glow.addColorStop(1, 'rgba(255, 214, 10, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 1.1, cy - cell * 1.1, cell * 2.2, cell * 2.2);

  ctx.fillStyle = PALETTE.exit;
  ctx.fillRect(cx - cell * 0.34, cy - cell * 0.34, cell * 0.14, cell * 0.68);
  ctx.fillRect(cx + cell * 0.2, cy - cell * 0.34, cell * 0.14, cell * 0.68);
  ctx.fillRect(cx - cell * 0.34, cy - cell * 0.34, cell * 0.68, cell * 0.12);
  ctx.fillStyle = '#7a4a21';
  ctx.font = `bold ${Math.max(11, cell * 0.26)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', cx, cy + cell * 0.52);
}

/** The gold key, until the keeper picks it up. */
function drawKey(ctx, run, geo) {
  const maze = run.maze;
  if (run.keyTaken) return;
  const { cell, originX, originY } = geo;
  const cx = originX + maze.key.x * cell + cell / 2;
  const cy = originY + maze.key.y * cell + cell / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = PALETTE.key;
  ctx.strokeStyle = '#8a6d00';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-cell * 0.16, 0, cell * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(-cell * 0.02, -cell * 0.05, cell * 0.36, cell * 0.1);
  ctx.fillRect(cell * 0.22, -cell * 0.05, cell * 0.08, cell * 0.2);
  ctx.fillRect(cell * 0.32, -cell * 0.05, cell * 0.08, cell * 0.16);
  ctx.restore();
}

/** The locked door: barred gate across its edge, with a gold lock. */
function drawDoor(ctx, run, geo) {
  const maze = run.maze;
  const door = maze.door;
  if (door.open) return;
  const { cell, originX, originY } = geo;
  const horizontal = door.from.y === door.to.y;
  const edgeX = horizontal
    ? originX + Math.max(door.from.x, door.to.x) * cell
    : originX + door.from.x * cell + cell / 2;
  const edgeY = horizontal
    ? originY + door.from.y * cell + cell / 2
    : originY + Math.max(door.from.y, door.to.y) * cell;
  ctx.save();
  ctx.translate(edgeX, edgeY);
  if (!horizontal) ctx.rotate(Math.PI / 2);
  ctx.fillStyle = PALETTE.door;
  for (let index = -1; index <= 1; index += 1) {
    ctx.fillRect(index * cell * 0.22 - cell * 0.05, -cell * 0.5, cell * 0.1, cell);
  }
  ctx.fillRect(-cell * 0.5, -cell * 0.08, cell, cell * 0.16);
  ctx.fillStyle = PALETTE.doorLock;
  ctx.beginPath();
  ctx.arc(0, 0, cell * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a4a21';
  ctx.fillRect(-cell * 0.03, -cell * 0.02, cell * 0.06, cell * 0.12);
  ctx.restore();
}

/** Fog pockets: soft violet mist the keeper may blunder into. */
function drawFogPockets(ctx, run, geo) {
  const { cell, originX, originY } = geo;
  for (const pocket of run.maze.pockets) {
    const cx = originX + pocket.x * cell + cell / 2;
    const cy = originY + pocket.y * cell + cell / 2;
    const mist = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 0.85);
    mist.addColorStop(0, 'rgba(125, 106, 158, 0.55)');
    mist.addColorStop(1, 'rgba(125, 106, 158, 0)');
    ctx.fillStyle = mist;
    ctx.fillRect(cx - cell, cy - cell, cell * 2, cell * 2);
  }
}

/** A small "start" marker on the keeper's home cell. */
function drawStartMarker(ctx, run, geo) {
  const maze = run.maze;
  const { cell, originX, originY } = geo;
  const cx = originX + maze.start.x * cell + cell / 2;
  const cy = originY + maze.start.y * cell + cell / 2;
  ctx.strokeStyle = '#5b6b8c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#5b6b8c';
  ctx.font = `bold ${Math.max(10, cell * 0.22)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('S', cx, cy);
}

/** The keeper: a warm lantern glow with a dark hooded figure at its heart. */
function drawPlayer(ctx, run, geo, nowSeconds) {
  const { cell, originX, originY } = geo;
  let px = run.player.x;
  let py = run.player.y;
  if (run.slide !== null) {
    const progress = slideProgress(run, nowSeconds);
    const eased = progress * progress * (3 - 2 * progress);
    px = run.slide.from.x + (run.slide.to.x - run.slide.from.x) * eased;
    py = run.slide.from.y + (run.slide.to.y - run.slide.from.y) * eased;
  }
  const cx = originX + px * cell + cell / 2;
  const cy = originY + py * cell + cell / 2;

  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 1.15);
  glow.addColorStop(0, PALETTE.playerGlow);
  glow.addColorStop(1, 'rgba(255, 183, 3, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 1.15, cy - cell * 1.15, cell * 2.3, cell * 2.3);

  ctx.fillStyle = '#232a3d';
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.player;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.05, cell * 0.11, 0, Math.PI * 2);
  ctx.fill();
}

/** The sidebar: timer, steps, keys, tunnels, minimap, message, legend, help. */
function drawSidebar(ctx, run, nowSeconds) {
  const x = SIDEBAR.x;
  const width = SIDEBAR.width;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('MERCUSUAR KABUT', x, 54);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Fog Lighthouse Maze — cari jalan keluarnya.', x, 78);

  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(`Level ${run.levelNumber} · ${run.level.name}`, x, 112);

  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText(formatTime(run.elapsedSeconds), x, 162);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('WAKTU', x + 150, 140);
  ctx.fillText('Jalan buntu +5 dtk', x + 150, 160);

  drawStat(ctx, x, 196, 'LANGKAH', String(run.steps));
  drawStat(ctx, x + 130, 196, 'DIJELAJAHI', `${Math.round(exploredFraction(run) * 100)}%`);
  drawStat(ctx, x + 260, 196, 'SKOR', String(run.score || scorePreview(run)));

  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(`Kunci: ${run.keys > 0 ? '★ 1' : '— 0'}`, x, 232);
  ctx.fillText(`Terowongan: ${'⬢ '.repeat(Math.max(0, run.tunnels)) || '— habis'}`, x + 150, 232);

  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('PETA — TERISI SAAT KAMU JALAN', x, 252);
  drawMinimap(ctx, run, MINIMAP_RECT, nowSeconds);

  const message = nowSeconds < run.messageUntil ? run.message : 'Ikuti cahaya. Hindari kabut ungu.';
  ctx.fillStyle = nowSeconds < run.messageUntil ? PALETTE.accent : PALETTE.muted;
  ctx.font = '15px system-ui, sans-serif';
  wrapText(ctx, message, x, 528, width, 19);

  drawTunnelButton(ctx, run);
  drawLegend(ctx, x, 614);
  drawHelp(ctx, x, 712);
}

/** One small labelled number in the stats row. */
function drawStat(ctx, x, y, label, value) {
  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(label, x, y - 18);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(value, x, y);
}

/** The tunnel button: a real button, clickable and keyboard-bound to T. */
function drawTunnelButton(ctx, run) {
  const button = TUNNEL_BUTTON;
  ctx.fillStyle = run.tunnels > 0 ? '#3a2c07' : '#1a2233';
  ctx.strokeStyle = run.tunnels > 0 ? PALETTE.accent : PALETTE.panelEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, button.x, button.y, button.width, button.height, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = run.tunnels > 0 ? PALETTE.accent : PALETTE.muted;
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    run.tunnels > 0 ? `⛏  Terowongan (T) — ${run.tunnels} tersisa` : '⛏  Terowongan habis',
    button.x + button.width / 2,
    button.y + 28,
  );
  ctx.textAlign = 'left';
}

/** Legend: what each mark on the map means. */
function drawLegend(ctx, x, y) {
  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('LEGENDA', x, y);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('●  Kamu (lentera)      ★  Kunci emas', x, y + 22);
  ctx.fillText('⬢  Terowongan         ▦  Pintu terkunci', x, y + 44);
  ctx.fillText('✦  Jalan keluar        ☁  Kabut — gelapkan peta', x, y + 66);
}

/** Controls, in small print at the bottom. */
function drawHelp(ctx, x, y) {
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Gerak: WASD / panah · Klik petak sebelah untuk jalan', x, y);
  ctx.fillText('T: terowongan · R: level baru · M: suara', x, y + 20);
  ctx.fillText('Skor = level − waktu − langkah − jalan buntu.', x, y + 40);
}

/** The score the run would hold right now, before the level ends. */
function scorePreview(run) {
  const raw =
    1000 * run.levelNumber -
    Math.floor(run.elapsedSeconds) * 10 -
    run.steps * 2 -
    run.deadEnds * 25;
  return Math.max(0, raw);
}

/** Title overlay: story, goal and controls over the dimmed maze. */
function drawTitleOverlay(ctx, run) {
  ctx.fillStyle = 'rgba(11, 18, 32, 0.72)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const panel = { x: 300, y: 190, width: 680, height: 420 };
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, panel.x, panel.y, panel.width, panel.height, 14);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('MERCUSUAR KABUT', CANVAS_WIDTH / 2, panel.y + 70);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('Fog Lighthouse Maze', CANVAS_WIDTH / 2, panel.y + 102);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Kamu penjaga mercusuar. Kabut menelan labirin di bawah menara —', CANVAS_WIDTH / 2, panel.y + 150);
  ctx.fillText('temukan jalan keluar sebelum lentera padam.', CANVAS_WIDTH / 2, panel.y + 176);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('★ Ambil kunci emas untuk membuka pintu terkunci.', CANVAS_WIDTH / 2, panel.y + 224);
  ctx.fillText('⛏  Sekali per level, terobos satu dinding dengan terowongan.', CANVAS_WIDTH / 2, panel.y + 250);
  ctx.fillText('☁  Kabut ungu menggelapkan petamu — salah jalan ada harganya.', CANVAS_WIDTH / 2, panel.y + 276);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillText('Tekan Enter atau klik untuk mulai', CANVAS_WIDTH / 2, panel.y + 340);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('WASD / panah untuk jalan · T terowongan · R level baru', CANVAS_WIDTH / 2, panel.y + 372);
  ctx.textAlign = 'left';
}

/** Level-clear overlay: the run's numbers and the way to the next level. */
function drawClearOverlay(ctx, run) {
  ctx.fillStyle = 'rgba(11, 18, 32, 0.68)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const panel = { x: 340, y: 210, width: 600, height: 380 };
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 2;
  roundRect(ctx, panel.x, panel.y, panel.width, panel.height, 14);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.good;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('✦ JALAN KELUAR DITEMUKAN ✦', CANVAS_WIDTH / 2, panel.y + 66);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`Level ${run.levelNumber} · ${run.level.name} selesai!`, CANVAS_WIDTH / 2, panel.y + 106);

  const rows = [
    ['Waktu', formatTime(run.elapsedSeconds)],
    ['Langkah', String(run.steps)],
    ['Jalan buntu', String(run.deadEnds)],
    ['Kabut menerjang', String(run.fogHits)],
    ['SKOR', String(run.score)],
  ];
  ctx.font = '19px system-ui, sans-serif';
  rows.forEach(([label, value], index) => {
    const y = panel.y + 152 + index * 32;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'right';
    ctx.fillText(label, CANVAS_WIDTH / 2 - 20, y);
    ctx.fillStyle = label === 'SKOR' ? PALETTE.accent : PALETTE.text;
    ctx.font = label === 'SKOR' ? 'bold 21px system-ui, sans-serif' : '19px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(value, CANVAS_WIDTH / 2 + 20, y);
    ctx.font = '19px system-ui, sans-serif';
  });

  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Tekan Enter untuk level berikutnya →', CANVAS_WIDTH / 2, panel.y + 336);
  ctx.textAlign = 'left';
}

/** mm:ss from seconds, flooring the fraction. */
export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

/** Word-wrap a message into at most two lines inside the sidebar. */
function wrapText(ctx, text, x, y, width, lineHeight) {
  const words = text.split(' ');
  const lines = [''];
  for (const word of words) {
    const candidate = lines[lines.length - 1] === '' ? word : `${lines[lines.length - 1]} ${word}`;
    if (ctx.measureText(candidate).width > width && lines[lines.length - 1] !== '') {
      lines.push(word);
    } else {
      lines[lines.length - 1] = candidate;
    }
  }
  lines.slice(0, 2).forEach((line, index) => {
    ctx.fillText(line, x, y + index * lineHeight);
  });
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

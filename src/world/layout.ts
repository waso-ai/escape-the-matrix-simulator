import type { GameId } from '../shared/games';

/**
 * Casino floor layout in world units (1600 × 1000).
 * Early games sit near the entrance, high-level games in the VIP lounge at the back.
 */
export const WORLD_W = 1600;
export const WORLD_H = 1000;
export const AVATAR_R = 24;
export const WALL = 34;
export const SPAWN = { x: 800, y: 920 };

export type TableShape = 'round' | 'oval' | 'arc' | 'machine' | 'square';

export interface TablePlacement {
  game: GameId;
  x: number;
  y: number;
  w: number;
  h: number;
  shape: TableShape;
  felt: string;
}

export const TABLES: TablePlacement[] = [
  // Entrance area
  { game: 'coinflip', x: 430, y: 760, w: 200, h: 130, shape: 'round', felt: '#145a41' },
  { game: 'slots', x: 1170, y: 760, w: 260, h: 120, shape: 'machine', felt: '#3a2a12' },
  // Main hall
  { game: 'roulette', x: 230, y: 480, w: 240, h: 150, shape: 'oval', felt: '#145a41' },
  { game: 'wheel', x: 610, y: 480, w: 190, h: 150, shape: 'round', felt: '#2a1f4a' },
  { game: 'blackjack', x: 990, y: 480, w: 240, h: 150, shape: 'arc', felt: '#145a41' },
  { game: 'hilo', x: 1370, y: 480, w: 220, h: 150, shape: 'arc', felt: '#1a3f5a' },
  // VIP lounge
  { game: 'dice', x: 250, y: 175, w: 210, h: 140, shape: 'square', felt: '#5a1a2a' },
  { game: 'crash', x: 620, y: 175, w: 220, h: 140, shape: 'square', felt: '#1a1430' },
  { game: 'plinko', x: 980, y: 175, w: 200, h: 140, shape: 'machine', felt: '#2a1f4a' },
  { game: 'mines', x: 1350, y: 175, w: 210, h: 140, shape: 'square', felt: '#3a1a1a' },
];

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Velvet ropes separating the VIP lounge (gap in the middle), plus decor obstacles. */
export const ROPES: Rect[] = [
  { x: WALL, y: 318, w: 700 - WALL, h: 12 },
  { x: 900, y: 318, w: WORLD_W - WALL - 900, h: 12 },
];

export const PLANTS = [
  { x: 80, y: 930 },
  { x: 1520, y: 930 },
  { x: 80, y: 360 },
  { x: 1520, y: 360 },
  { x: 800, y: 600 },
];
export const PLANT_R = 26;

export function tableRect(t: TablePlacement): Rect {
  return { x: t.x - t.w / 2, y: t.y - t.h / 2, w: t.w, h: t.h };
}

/** Where the avatar stands to play at a table (in front of it). */
export function frontSpot(t: TablePlacement) {
  return { x: t.x, y: t.y + t.h / 2 + AVATAR_R + 18 };
}

export const OBSTACLES: Rect[] = [...TABLES.map(tableRect), ...ROPES];

function circleHitsRect(cx: number, cy: number, r: number, b: Rect) {
  const nx = Math.max(b.x, Math.min(cx, b.x + b.w));
  const ny = Math.max(b.y, Math.min(cy, b.y + b.h));
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}

export function isFree(x: number, y: number, r = AVATAR_R): boolean {
  if (x < WALL + r || x > WORLD_W - WALL - r || y < WALL + r || y > WORLD_H - WALL - r) return false;
  if (OBSTACLES.some((o) => circleHitsRect(x, y, r, o))) return false;
  if (PLANTS.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < (PLANT_R + r) ** 2)) return false;
  return true;
}

/** Move with collision, sliding along obstacles axis by axis. */
export function moveWithCollision(x: number, y: number, dx: number, dy: number) {
  let nx = x;
  let ny = y;
  if (dx && isFree(x + dx, y)) nx = x + dx;
  if (dy && isFree(nx, y + dy)) ny = y + dy;
  return { x: nx, y: ny };
}

// ---------- path finding (click-to-walk) ----------
const CELL = 20;
const COLS = Math.floor(WORLD_W / CELL);
const ROWS = Math.floor(WORLD_H / CELL);
let freeGrid: Uint8Array | null = null;

function grid() {
  if (!freeGrid) {
    freeGrid = new Uint8Array(COLS * ROWS);
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) freeGrid[r * COLS + c] = isFree(c * CELL + CELL / 2, r * CELL + CELL / 2) ? 1 : 0;
  }
  return freeGrid;
}

function nearestFreeCell(x: number, y: number): number | null {
  const g = grid();
  const c0 = Math.min(COLS - 1, Math.max(0, Math.floor(x / CELL)));
  const r0 = Math.min(ROWS - 1, Math.max(0, Math.floor(y / CELL)));
  for (let rad = 0; rad < 12; rad++) {
    let best: number | null = null;
    let bestD = Infinity;
    for (let r = r0 - rad; r <= r0 + rad; r++)
      for (let c = c0 - rad; c <= c0 + rad; c++) {
        if (r < 0 || c < 0 || r >= ROWS || c >= COLS || !g[r * COLS + c]) continue;
        const d = (c - c0) ** 2 + (r - r0) ** 2;
        if (d < bestD) {
          bestD = d;
          best = r * COLS + c;
        }
      }
    if (best !== null) return best;
  }
  return null;
}

/** Line of sight between two points (sampled), so paths can be shortened. */
function clearLine(ax: number, ay: number, bx: number, by: number) {
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 8);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!isFree(ax + (bx - ax) * t, ay + (by - ay) * t)) return false;
  }
  return true;
}

/**
 * Shortest walkable route (8-neighbour BFS on a 20-unit grid, then smoothed).
 * Returns the waypoints after `from`, ending at the reachable point closest to `to`.
 */
export function findPath(from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number }[] {
  if (clearLine(from.x, from.y, to.x, to.y) && isFree(to.x, to.y)) return [to];
  const g = grid();
  const start = nearestFreeCell(from.x, from.y);
  const goal = nearestFreeCell(to.x, to.y);
  if (start === null || goal === null) return [];
  const prev = new Int32Array(COLS * ROWS).fill(-1);
  prev[start] = start;
  const queue = [start];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    if (cur === goal) break;
    const r = Math.floor(cur / COLS);
    const c = cur % COLS;
    for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= ROWS || nc >= COLS) continue;
      const n = nr * COLS + nc;
      if (prev[n] !== -1 || !g[n]) continue;
      if (dr && dc && (!g[r * COLS + nc] || !g[nr * COLS + c])) continue; // no corner cutting
      prev[n] = cur;
      queue.push(n);
    }
  }
  if (prev[goal] === -1) return [];
  const cells: { x: number; y: number }[] = [];
  for (let cur = goal; cur !== start; cur = prev[cur]) cells.push({ x: (cur % COLS) * CELL + CELL / 2, y: Math.floor(cur / COLS) * CELL + CELL / 2 });
  cells.reverse();
  const goalPoint = isFree(to.x, to.y) ? to : cells[cells.length - 1] ?? from;
  cells.push(goalPoint);
  // String-pulling: keep only the waypoints that are needed.
  const out: { x: number; y: number }[] = [];
  let anchor = from;
  let i = 0;
  while (i < cells.length) {
    let j = cells.length - 1;
    while (j > i && !clearLine(anchor.x, anchor.y, cells[j].x, cells[j].y)) j--;
    out.push(cells[j]);
    anchor = cells[j];
    i = j + 1;
  }
  return out;
}

/** Table the avatar is close enough to interact with. */
export function nearbyTable(x: number, y: number): TablePlacement | null {
  let best: TablePlacement | null = null;
  let bestD = Infinity;
  for (const t of TABLES) {
    const r = tableRect(t);
    const nx = Math.max(r.x, Math.min(x, r.x + r.w));
    const ny = Math.max(r.y, Math.min(y, r.y + r.h));
    const d = Math.hypot(x - nx, y - ny);
    if (d < AVATAR_R + 46 && d < bestD) {
      best = t;
      bestD = d;
    }
  }
  return best;
}

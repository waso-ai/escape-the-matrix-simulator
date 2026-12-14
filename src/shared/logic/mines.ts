import { cryptoRng, shuffle, type Rng } from '../rng.ts';

export const MINES_TILES = 25;
export const MINES_EDGE = 0.97;

/** Random mine positions (indices 0..24). */
export function placeMines(count: number, rng: Rng = cryptoRng): Set<number> {
  const idx = shuffle(Array.from({ length: MINES_TILES }, (_, i) => i), rng);
  return new Set(idx.slice(0, count));
}

/**
 * Fair multiplier after `safe` revealed diamonds = 1 / P(all safe so far), times the edge.
 * P = Π (25−m−i)/(25−i) for i = 0 … safe−1.
 */
export function minesMultiplier(mines: number, safe: number): number {
  if (safe === 0) return 1;
  let p = 1;
  for (let i = 0; i < safe; i++) p *= (MINES_TILES - mines - i) / (MINES_TILES - i);
  return MINES_EDGE / p;
}

export function minesPayout(stake: number, mines: number, safe: number): number {
  return Math.floor(stake * minesMultiplier(mines, safe));
}

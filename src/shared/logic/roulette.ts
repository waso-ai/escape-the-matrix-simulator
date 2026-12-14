import { cryptoRng, type Rng } from '../rng.ts';

/** European single-zero wheel, pockets in clockwise order starting at 0. */
export const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12,
  35, 3, 26,
] as const;

export const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export type PocketColor = 'red' | 'black' | 'green';

export function colorOf(n: number): PocketColor {
  if (n === 0) return 'green';
  return RED_NUMBERS.has(n) ? 'red' : 'black';
}

/**
 * Bet keys: `n:17` (straight), `red`, `black`, `odd`, `even`, `low`, `high`,
 * `dozen:1..3`, `col:1..3`.
 */
export type BetKey = string;

export interface BetSpec {
  label: string;
  /** Payout odds "x to 1". */
  odds: number;
  covers: (n: number) => boolean;
}

export function describeBet(key: BetKey): BetSpec {
  const [kind, raw] = key.split(':');
  const v = Number(raw);
  switch (kind) {
    case 'n':
      return { label: `Zahl ${v}`, odds: 35, covers: (n) => n === v };
    case 'red':
      return { label: 'Rot', odds: 1, covers: (n) => colorOf(n) === 'red' };
    case 'black':
      return { label: 'Schwarz', odds: 1, covers: (n) => colorOf(n) === 'black' };
    case 'odd':
      return { label: 'Ungerade', odds: 1, covers: (n) => n !== 0 && n % 2 === 1 };
    case 'even':
      return { label: 'Gerade', odds: 1, covers: (n) => n !== 0 && n % 2 === 0 };
    case 'low':
      return { label: '1–18', odds: 1, covers: (n) => n >= 1 && n <= 18 };
    case 'high':
      return { label: '19–36', odds: 1, covers: (n) => n >= 19 && n <= 36 };
    case 'dozen':
      return { label: `${v}. Dutzend`, odds: 2, covers: (n) => n >= (v - 1) * 12 + 1 && n <= v * 12 };
    case 'col':
      // col:1 → 1,4,7…34 · col:2 → 2,5…35 · col:3 → 3,6…36
      return { label: `${v}. Kolonne`, odds: 2, covers: (n) => n !== 0 && ((n - 1) % 3) + 1 === v };
    default:
      throw new Error(`Unknown bet ${key}`);
  }
}

export type BetMap = Record<BetKey, number>;

export function totalStake(bets: BetMap): number {
  return Object.values(bets).reduce((a, b) => a + b, 0);
}

export interface SettleResult {
  returned: number;
  winningKeys: BetKey[];
}

/** Total coins returned (stake + winnings) for the drawn number. */
export function settleRoulette(bets: BetMap, n: number): SettleResult {
  let returned = 0;
  const winningKeys: BetKey[] = [];
  for (const [key, amount] of Object.entries(bets)) {
    const spec = describeBet(key);
    if (spec.covers(n)) {
      returned += amount * (spec.odds + 1);
      winningKeys.push(key);
    }
  }
  return { returned, winningKeys };
}

export function spinRoulette(rng: Rng = cryptoRng): number {
  return rng.int(37);
}

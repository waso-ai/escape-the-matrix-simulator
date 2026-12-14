import { cryptoRng, type Rng } from '../rng.ts';

/**
 * Glücksrad with 50 equally likely segments. A bet on value v pays v : 1.
 * Segment counts are chosen so every bet returns exactly 96 %:
 *   1 → 24×, 3 → 12×, 5 → 8×, 11 → 4×, 23 → 2×   (24·2 = 12·4 = 8·6 = 4·12 = 2·24 = 48 of 50)
 */
export const WHEEL_VALUES = [1, 3, 5, 11, 23] as const;
export type WheelValue = (typeof WHEEL_VALUES)[number];

const POSITIONS: Record<Exclude<WheelValue, 1>, number[]> = {
  23: [0, 25],
  11: [6, 19, 31, 44],
  5: [3, 9, 15, 22, 28, 34, 40, 47],
  3: [1, 5, 11, 14, 18, 21, 27, 30, 36, 38, 42, 49],
};

export const WHEEL_SEGMENTS: WheelValue[] = Array.from({ length: 50 }, (_, i) => {
  for (const v of [23, 11, 5, 3] as const) if (POSITIONS[v].includes(i)) return v;
  return 1;
});

export const WHEEL_COLORS: Record<WheelValue, string> = {
  1: '#3a3445',
  3: '#1f6fd1',
  5: '#138a5a',
  11: '#b38cff',
  23: '#e9c46a',
};

export function spinWheel(rng: Rng = cryptoRng): number {
  return rng.int(WHEEL_SEGMENTS.length);
}

export type WheelBets = Partial<Record<WheelValue, number>>;

/** Coins returned (stake included) for the segment that came up. */
export function wheelPayout(bets: WheelBets, segment: number): number {
  const v = WHEEL_SEGMENTS[segment];
  const stake = bets[v] ?? 0;
  return stake * (v + 1);
}

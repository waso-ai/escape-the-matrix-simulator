import { cryptoRng, type Rng } from '../rng.ts';

export const PLINKO_ROWS = 12;
/** Bucket multipliers (13 buckets). Binomial odds → RTP ≈ 97,5 %. */
export const PLINKO_MULTIPLIERS = [26, 9, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 9, 26];

/** One fair left/right bounce per row; bucket = number of right bounces. */
export function dropBall(rng: Rng = cryptoRng): { path: (0 | 1)[]; bucket: number } {
  const path = Array.from({ length: PLINKO_ROWS }, () => rng.int(2) as 0 | 1);
  return { path, bucket: path.reduce<number>((a, b) => a + b, 0) };
}

export function plinkoPayout(stake: number, bucket: number): number {
  return Math.floor(stake * PLINKO_MULTIPLIERS[bucket]);
}

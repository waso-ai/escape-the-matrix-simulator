import { cryptoRng, type Rng } from '../rng.ts';

/**
 * Crash: a multiplier climbs from ×1,00 until it crashes at a random point.
 * Crash point C with P(C ≥ m) = 0,97 / m for every m ≥ 1 → cashing out at any
 * target m returns exactly 97 % on average. About 3 % of rounds crash instantly.
 */
export const CRASH_EDGE = 0.97;
export const CRASH_MAX = 1000;
/** Growth rate per second: m(t) = e^(k·t)  → ×2 after ≈ 3,9 s, ×10 after ≈ 12,8 s. */
export const CRASH_GROWTH = 0.18;

export function drawCrashPoint(rng: Rng = cryptoRng): number {
  const u = rng.int(1_000_000) / 1_000_000; // [0, 1)
  const raw = CRASH_EDGE / (1 - u);
  if (raw < 1) return 1; // instant crash
  return Math.min(CRASH_MAX, Math.floor(raw * 100) / 100);
}

export function multiplierAt(seconds: number, growth = CRASH_GROWTH): number {
  return Math.floor(Math.exp(growth * Math.max(0, seconds)) * 100) / 100;
}

/** Seconds until the multiplier reaches m. */
export function timeToReach(m: number, growth = CRASH_GROWTH): number {
  return Math.log(Math.max(1, m)) / growth;
}

export function crashPayout(stake: number, cashedAt: number): number {
  return Math.floor(stake * Math.min(cashedAt, CRASH_MAX));
}

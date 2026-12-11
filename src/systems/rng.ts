/**
 * Unbiased random integers backed by the Web Crypto API.
 * Uses rejection sampling so every outcome has exactly equal probability.
 */
const buffer = new Uint32Array(1);
const RANGE = 0x1_0000_0000; // 2^32

function randomUint32(): number {
  crypto.getRandomValues(buffer);
  return buffer[0];
}

/** Random integer in [0, max). */
export function randomInt(max: number): number {
  if (!Number.isInteger(max) || max <= 0) throw new Error(`randomInt: invalid max ${max}`);
  const limit = RANGE - (RANGE % max);
  let value: number;
  do {
    value = randomUint32();
  } while (value >= limit);
  return value % max;
}

/** Pick an index according to integer weights. */
export function weightedIndex(weights: readonly number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = randomInt(total);
  for (let i = 0; i < weights.length; i++) {
    if (roll < weights[i]) return i;
    roll -= weights[i];
  }
  return weights.length - 1;
}

/** In-place Fisher–Yates shuffle. */
export function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

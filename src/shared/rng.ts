/**
 * Random numbers for all games. `cryptoRng` is unbiased and unpredictable (solo + co-op);
 * `seededRng` is reproducible (daily challenge: the same draws for everyone).
 */
export interface Rng {
  /** Uniform integer in [0, max). */
  int(max: number): number;
}

const RANGE = 0x1_0000_0000; // 2^32

/** Rejection sampling so every outcome has exactly the same probability. */
function uniform(max: number, next: () => number): number {
  if (!Number.isInteger(max) || max <= 0) throw new Error(`rng: invalid max ${max}`);
  const limit = RANGE - (RANGE % max);
  let value: number;
  do {
    value = next();
  } while (value >= limit);
  return value % max;
}

const buffer = new Uint32Array(1);
export const cryptoRng: Rng = {
  int: (max) =>
    uniform(max, () => {
      crypto.getRandomValues(buffer);
      return buffer[0];
    }),
};

/** Reproducible generator (xmur3 hash → sfc32). */
export function seededRng(seed: string): Rng {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  const hash = () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
  let a = hash();
  let b = hash();
  let c = hash();
  let d = hash();
  const next = () => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
  for (let i = 0; i < 12; i++) next();
  return { int: (max) => uniform(max, next) };
}

/** Random integer in [0, max). */
export function randomInt(max: number, rng: Rng = cryptoRng): number {
  return rng.int(max);
}

/** Pick an index according to integer weights. */
export function weightedIndex(weights: readonly number[], rng: Rng = cryptoRng): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng.int(total);
  for (let i = 0; i < weights.length; i++) {
    if (roll < weights[i]) return i;
    roll -= weights[i];
  }
  return weights.length - 1;
}

/** In-place Fisher–Yates shuffle. */
export function shuffle<T>(items: T[], rng: Rng = cryptoRng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

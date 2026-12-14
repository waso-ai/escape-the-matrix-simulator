import { cryptoRng, type Rng } from '../rng.ts';

/** House edge 1 %: a fair game would pay 100 / chance. */
export const HOUSE_FACTOR = 0.99;
export const MIN_CHANCE = 2;
export const MAX_CHANCE = 95;

export type DiceMode = 'under' | 'over';

/** Roll 0.00 – 99.99 (10.000 equally likely outcomes). */
export function rollDice(rng: Rng = cryptoRng): number {
  return rng.int(10000) / 100;
}

/**
 * Win chance in percent. Target is a whole number 1..99.
 * under → roll < target   (target % chance)
 * over  → roll ≥ target   (100 − target % chance)
 */
export function winChance(mode: DiceMode, target: number): number {
  return mode === 'under' ? target : 100 - target;
}

export function multiplier(chance: number): number {
  return Math.floor(((100 * HOUSE_FACTOR) / chance) * 10000) / 10000;
}

export function isWin(mode: DiceMode, target: number, roll: number): boolean {
  return mode === 'under' ? roll < target : roll >= target;
}

export function dicePayout(stake: number, chance: number): number {
  return Math.floor(stake * multiplier(chance));
}

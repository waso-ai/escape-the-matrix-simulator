import { cryptoRng, type Rng } from '../rng.ts';

/**
 * Higher or Lower with an infinite deck: each card rank 1 (A) … 13 (K) is equally likely.
 * A guess wins only on a strictly higher / lower rank; ties lose.
 * Step multiplier = 0.97 / P(win) → 3 % house edge per step.
 */
export const HILO_EDGE = 0.97;
export const HILO_MAX = 1000;
export const RANK_LABELS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS = ['♠', '♥', '♦', '♣'] as const;

export interface HiloCard {
  rank: number; // 1..13
  suit: (typeof SUITS)[number];
  id: number;
}

let serial = 0;
export function drawHiloCard(rng: Rng = cryptoRng): HiloCard {
  return { rank: rng.int(13) + 1, suit: SUITS[rng.int(4)], id: ++serial };
}

export type Guess = 'higher' | 'lower';

export function winProbability(rank: number, guess: Guess): number {
  return guess === 'higher' ? (13 - rank) / 13 : (rank - 1) / 13;
}

export function stepMultiplier(rank: number, guess: Guess): number {
  const p = winProbability(rank, guess);
  return p > 0 ? HILO_EDGE / p : 0;
}

export function isCorrect(prev: number, next: number, guess: Guess): boolean {
  return guess === 'higher' ? next > prev : next < prev;
}

export function hiloPayout(stake: number, multiplier: number): number {
  return Math.floor(stake * Math.min(multiplier, HILO_MAX));
}

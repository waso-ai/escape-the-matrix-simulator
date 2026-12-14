import { cryptoRng, type Rng } from '../rng.ts';

export type Side = 'heads' | 'tails';
/** Fair 50/50 coin, pays 1.96× (2 % house edge). */
export const COINFLIP_MULTIPLIER = 1.96;

export function flipCoin(rng: Rng = cryptoRng): Side {
  return rng.int(2) === 0 ? 'heads' : 'tails';
}

export function coinflipPayout(stake: number, pick: Side, result: Side): number {
  return pick === result ? Math.floor(stake * COINFLIP_MULTIPLIER) : 0;
}

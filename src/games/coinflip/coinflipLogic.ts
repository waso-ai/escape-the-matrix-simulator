import { randomInt } from '../../systems/rng.ts';

export type Side = 'heads' | 'tails';
/** Fair 50/50 coin, pays 1.96× (2 % house edge). */
export const COINFLIP_MULTIPLIER = 1.96;

export function flipCoin(): Side {
  return randomInt(2) === 0 ? 'heads' : 'tails';
}

export function coinflipPayout(stake: number, pick: Side, result: Side): number {
  return pick === result ? Math.floor(stake * COINFLIP_MULTIPLIER) : 0;
}

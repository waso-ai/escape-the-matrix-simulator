import { cryptoRng, shuffle, type Rng } from '../rng.ts';

export type Suit = '♠' | '♥' | '♦' | '♣';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export interface Card {
  id: string;
  rank: Rank;
  suit: Suit;
}

const SUITS: Suit[] = ['♠', '♥', '♦', '♣'];
const RANKS: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export const DECKS = 6;
/** Reshuffle once fewer than this many cards remain (~25% penetration left). */
export const RESHUFFLE_AT = Math.floor(DECKS * 52 * 0.25);

let serial = 0;
export function createShoe(decks = DECKS, rng: Rng = cryptoRng): Card[] {
  const cards: Card[] = [];
  for (let d = 0; d < decks; d++)
    for (const suit of SUITS) for (const rank of RANKS) cards.push({ id: `c${serial++}`, rank, suit });
  return shuffle(cards, rng);
}

export function cardValue(rank: Rank): number {
  if (rank === 'A') return 11;
  if (rank === 'J' || rank === 'Q' || rank === 'K') return 10;
  return Number(rank);
}

export interface HandValue {
  total: number;
  /** True if an ace is still counted as 11. */
  soft: boolean;
}

export function handValue(cards: Card[]): HandValue {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += cardValue(c.rank);
    if (c.rank === 'A') aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 };
}

export function isBlackjack(cards: Card[]): boolean {
  return cards.length === 2 && handValue(cards).total === 21;
}

export function isRed(card: Card) {
  return card.suit === '♥' || card.suit === '♦';
}

/** Dealer draws to 17 and stands on all 17s (S17). */
export function dealerShouldHit(cards: Card[]): boolean {
  return handValue(cards).total < 17;
}

export type Outcome = 'blackjack' | 'win' | 'push' | 'lose' | 'bust' | 'dealerBlackjack';

/** Coins returned to the player (stake included). Blackjack pays 3:2, rounded down to whole coins. */
export function payoutFor(outcome: Outcome, stake: number): number {
  switch (outcome) {
    case 'blackjack':
      return stake + Math.floor(stake * 1.5);
    case 'win':
      return stake * 2;
    case 'push':
      return stake;
    default:
      return 0;
  }
}

export function compareHands(player: Card[], dealer: Card[]): Outcome {
  const p = handValue(player).total;
  const d = handValue(dealer).total;
  if (p > 21) return 'bust';
  if (d > 21) return 'win';
  if (p > d) return 'win';
  if (p < d) return 'lose';
  return 'push';
}

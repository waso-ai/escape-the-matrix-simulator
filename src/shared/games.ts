/**
 * Game metadata — shared by client and server.
 * `unlockLevel` is the 0-based level index at which the game becomes available
 * (index 0 = Level 1). Change the unlock table here only.
 */
export type GameId = 'coinflip' | 'slots' | 'roulette' | 'wheel' | 'blackjack' | 'hilo' | 'dice' | 'crash' | 'plinko' | 'mines';

export interface GameMeta {
  id: GameId;
  name: string;
  tagline: string;
  edge: string;
  unlockLevel: number;
  /** Highest possible return as a multiple of the total stake (server-side sanity check). */
  maxMultiplier: number;
}

export const GAME_META: GameMeta[] = [
  { id: 'coinflip', name: 'Coinflip', tagline: 'Kopf oder Zahl · ×1,96', edge: 'RTP 98 %', unlockLevel: 0, maxMultiplier: 1.96 },
  { id: 'slots', name: 'Slots', tagline: '5 Walzen, 5 Linien, Wild-Kronen', edge: 'RTP 95,7 %', unlockLevel: 0, maxMultiplier: 2500 },
  { id: 'roulette', name: 'Roulette', tagline: 'Europäisch · Zahlen, Farben, Dutzende', edge: 'RTP 97,3 %', unlockLevel: 1, maxMultiplier: 36 },
  { id: 'wheel', name: 'Glücksrad', tagline: '50 Felder · setze auf 1, 3, 5, 11 oder 23', edge: 'RTP 96 %', unlockLevel: 1, maxMultiplier: 24 },
  { id: 'blackjack', name: 'Blackjack', tagline: 'Schlag den Dealer · 3:2 für Blackjack', edge: 'RTP ≈ 99 %', unlockLevel: 2, maxMultiplier: 2.5 },
  { id: 'hilo', name: 'Higher or Lower', tagline: 'Höher oder tiefer? Multiplikator wächst', edge: 'RTP 97 %', unlockLevel: 2, maxMultiplier: 1000 },
  { id: 'dice', name: 'Dice', tagline: 'Wähle dein Risiko · bis ×49,5', edge: 'RTP 99 %', unlockLevel: 3, maxMultiplier: 49.5 },
  { id: 'crash', name: 'Crash', tagline: 'Steig rechtzeitig aus, bevor es kracht', edge: 'RTP 97 %', unlockLevel: 3, maxMultiplier: 1000 },
  { id: 'plinko', name: 'Plinko', tagline: '12 Reihen · bis ×26', edge: 'RTP 97,5 %', unlockLevel: 4, maxMultiplier: 26 },
  { id: 'mines', name: 'Mines', tagline: 'Finde Diamanten, meide Minen', edge: 'RTP 97 %', unlockLevel: 5, maxMultiplier: 5000 },
];

export const GAME_BY_ID = Object.fromEntries(GAME_META.map((g) => [g.id, g])) as Record<GameId, GameMeta>;

export function isGameId(v: unknown): v is GameId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(GAME_BY_ID, v);
}

export function isUnlocked(game: GameId, highestLevelIndex: number) {
  return GAME_BY_ID[game].unlockLevel <= highestLevelIndex;
}

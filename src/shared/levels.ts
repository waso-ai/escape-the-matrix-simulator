/**
 * Level configuration — shared by client and server. Tweak values here to rebalance.
 * Levels beyond the defined list are generated automatically (endless "Legend" tiers).
 */
export interface LevelTheme {
  accent: string;
  accentSoft: string;
  tier: string;
}

export interface LevelDefinition {
  index: number;
  id: number;
  name: string;
  /** Base balance at the start of every attempt (before upgrades). */
  startCapital: number;
  /** Balance needed to clear the level. */
  target: number;
  minBet: number;
  difficulty: string;
  challenge: string;
  theme: LevelTheme;
}

/** Every level must be cleared within this time (before time upgrades). */
export const LEVEL_TIME_MS = 300_000;

type BaseLevel = Omit<LevelDefinition, 'index' | 'id'>;

const BASE_LEVELS: BaseLevel[] = [
  {
    name: 'Rookie',
    startCapital: 100,
    target: 250,
    minBet: 1,
    difficulty: 'Leicht',
    challenge: 'Verwandle 100 Coins in 250. Coinflip und Slots warten.',
    theme: { accent: '#d08a4f', accentSoft: '#7a4a26', tier: 'Bronze' },
  },
  {
    name: 'Amateur',
    startCapital: 250,
    target: 750,
    minBet: 5,
    difficulty: 'Mittel',
    challenge: 'Das Roulette-Rad dreht sich jetzt für dich. Verdreifache dein Kapital.',
    theme: { accent: '#c9d1dc', accentSoft: '#5d6673', tier: 'Silber' },
  },
  {
    name: 'High Roller',
    startCapital: 750,
    target: 2000,
    minBet: 10,
    difficulty: 'Anspruchsvoll',
    challenge: 'Blackjack und Higher or Lower sind offen. Lies die Karten.',
    theme: { accent: '#f2c75c', accentSoft: '#8a6a1f', tier: 'Gold' },
  },
  {
    name: 'VIP',
    startCapital: 2000,
    target: 5000,
    minBet: 25,
    difficulty: 'Schwer',
    challenge: 'Würfel in der Lounge: Du bestimmst das Risiko selbst.',
    theme: { accent: '#3fd4a0', accentSoft: '#1a6b52', tier: 'Smaragd' },
  },
  {
    name: 'Elite',
    startCapital: 5000,
    target: 15000,
    minBet: 50,
    difficulty: 'Extrem',
    challenge: 'Plinko ist freigeschaltet. Lass die Kugel fallen.',
    theme: { accent: '#b38cff', accentSoft: '#553a8f', tier: 'Amethyst' },
  },
  {
    name: 'Legend',
    startCapital: 15000,
    target: 50000,
    minBet: 100,
    difficulty: 'Legendär',
    challenge: 'Mines ist offen. 50.000 Coins machen dich zur Legende.',
    theme: { accent: '#ff6b8b', accentSoft: '#8f2741', tier: 'Rubin' },
  },
];

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const ENDLESS_THEMES: LevelTheme[] = [
  { accent: '#5ee1ff', accentSoft: '#1d5f73', tier: 'Saphir' },
  { accent: '#ffe4a0', accentSoft: '#8c6c2a', tier: 'Platin' },
  { accent: '#ff9f43', accentSoft: '#8a4a12', tier: 'Feuer' },
];

const cache = new Map<number, LevelDefinition>();

export function getLevel(index: number): LevelDefinition {
  const i = Math.max(0, Math.floor(index));
  const hit = cache.get(i);
  if (hit) return hit;
  let level: LevelDefinition;
  if (i < BASE_LEVELS.length) {
    level = { ...BASE_LEVELS[i], index: i, id: i + 1 };
  } else {
    const prev = getLevel(i - 1);
    const n = i - BASE_LEVELS.length + 2; // Legend II, III, …
    level = {
      index: i,
      id: i + 1,
      name: `Legend ${ROMAN[n - 1] ?? n}`,
      startCapital: prev.target,
      target: prev.target * 3,
      minBet: prev.minBet * 2,
      difficulty: 'Endlos',
      challenge: 'Endlos-Modus: Jede Stufe verdreifacht das Ziel.',
      theme: ENDLESS_THEMES[(n - 2) % ENDLESS_THEMES.length],
    };
  }
  cache.set(i, level);
  return level;
}

/** Number of hand-designed levels (the "story"). */
export const STORY_LEVELS = BASE_LEVELS.length;

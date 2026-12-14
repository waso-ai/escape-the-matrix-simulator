/**
 * Level configuration — shared by client and server. Tweak values here to rebalance.
 * Levels beyond the defined list are generated automatically (endless "Neustart" tiers).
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
    name: 'Schläfer',
    startCapital: 100,
    target: 250,
    minBet: 1,
    difficulty: 'Leicht',
    challenge: 'Mach aus 100 Coins 250. Irgendetwas an diesem Casino stimmt nicht.',
    theme: { accent: '#d08a4f', accentSoft: '#7a4a26', tier: 'Bronze' },
  },
  {
    name: 'Zweifler',
    startCapital: 250,
    target: 750,
    minBet: 5,
    difficulty: 'Mittel',
    challenge: 'Roulette und Glücksrad sind offen. Immer wieder dieselben Gesichter – achte auf die Muster.',
    theme: { accent: '#c9d1dc', accentSoft: '#5d6673', tier: 'Silber' },
  },
  {
    name: 'Erwachter',
    startCapital: 750,
    target: 2000,
    minBet: 10,
    difficulty: 'Anspruchsvoll',
    challenge: 'Blackjack und Higher or Lower sind offen. Du siehst zum ersten Mal den Code hinter den Karten.',
    theme: { accent: '#f2c75c', accentSoft: '#8a6a1f', tier: 'Gold' },
  },
  {
    name: 'Codeleser',
    startCapital: 2000,
    target: 5000,
    minBet: 25,
    difficulty: 'Schwer',
    challenge: 'Dice und Crash in der Lounge sind offen. Die ersten Risse in den Wänden sind echt.',
    theme: { accent: '#3fd4a0', accentSoft: '#1a6b52', tier: 'Smaragd' },
  },
  {
    name: 'Operator',
    startCapital: 5000,
    target: 15000,
    minBet: 50,
    difficulty: 'Extrem',
    challenge: 'Plinko ist offen. Die Simulation merkt, dass du gewinnst, und wehrt sich.',
    theme: { accent: '#b38cff', accentSoft: '#553a8f', tier: 'Amethyst' },
  },
  {
    name: 'Legend',
    startCapital: 15000,
    target: 50000,
    minBet: 100,
    difficulty: 'Legendär',
    challenge: 'Mines ist offen. 50.000 Coins, dann öffnet sich der Ausgang.',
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
    const n = i - BASE_LEVELS.length + 1; // Neustart I, II, …
    level = {
      index: i,
      id: i + 1,
      name: `Neustart ${ROMAN[n - 1] ?? n}`,
      startCapital: prev.target,
      target: prev.target * 3,
      minBet: prev.minBet * 2,
      difficulty: 'Endlos',
      challenge: 'Die Simulation hat neu gestartet. Endlos-Modus: Jede Stufe verdreifacht das Ziel.',
      theme: ENDLESS_THEMES[(n - 1) % ENDLESS_THEMES.length],
    };
  }
  cache.set(i, level);
  return level;
}

/** Number of hand-designed levels (the "story"). */
export const STORY_LEVELS = BASE_LEVELS.length;
/** Clearing this level is the escape from the simulation (ending sequence). */
export const ESCAPE_LEVEL_INDEX = STORY_LEVELS - 1;

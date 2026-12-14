/**
 * Daily challenge: one level per day with fixed numbers and fixed draws, the same for everyone.
 * Level and limits follow from the date alone; the draws additionally depend on a secret of the
 * server (the source code is public, otherwise anyone could compute tomorrow's results).
 */
import type { GameId } from './games.ts';
import { getLevel } from './levels.ts';
import { seededRng, type Rng } from './rng.ts';
import { createRun, type RunState } from './run.ts';
import { computeEffects } from './upgrades.ts';

export interface DailyDef {
  /** YYYY-MM-DD */
  date: string;
  levelIndex: number;
  startCapital: number;
  target: number;
  minBet: number;
  timeLimitMs: number;
}

export interface DailyEntry {
  name: string;
  won: boolean;
  balance: number;
  timeMs: number;
}

export interface DailyBoard {
  def: DailyDef;
  top: DailyEntry[];
  /** Number of scored attempts today. */
  total: number;
  /** The asking player's scored result. */
  own: { rank: number; entry: DailyEntry } | null;
  /** This name has already used its scored attempt (finished or still running). */
  used: boolean;
}

export const BOARD_SIZE = 20;

/** The challenge changes at midnight in Vienna / Berlin. */
export function dailyDate(now: number): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vienna' }).format(now);
}

const pick = <T>(items: readonly T[], rng: Rng): T => items[rng.int(items.length)];

export function dailyDef(date: string): DailyDef {
  const rng = seededRng(`daily:${date}`);
  const levelIndex = 2 + rng.int(4); // levels 3 to 6, so there is a choice of games
  const level = getLevel(levelIndex);
  const startCapital = Math.round((level.startCapital * pick([0.8, 1, 1.2], rng)) / 10) * 10;
  return {
    date,
    levelIndex,
    startCapital,
    target: Math.round((startCapital * pick([2, 2.5, 3], rng)) / 10) * 10,
    minBet: level.minBet,
    timeLimitMs: pick([180_000, 240_000, 300_000], rng),
  };
}

/** The run everybody gets: no upgrades, only the numbers of the day. */
export function createDailyRun(def: DailyDef): RunState {
  const run = createRun(def.levelIndex, computeEffects({}), () => 0);
  return {
    ...run,
    balance: def.startCapital,
    startCapital: def.startCapital,
    baseStartCapital: def.startCapital,
    minBalance: def.startCapital,
    maxBalance: def.startCapital,
    target: def.target,
    minBet: def.minBet,
    timeLimitMs: def.timeLimitMs,
  };
}

/**
 * Draws of the day: the n-th round of a game has the same luck for everybody, no matter what
 * was played before it. Glitch events come at the same moments, too.
 */
export function dailyRngs(date: string, secret: string) {
  return {
    rngFor: (game: GameId, n: number) => seededRng(`${secret}:${date}:${game}:${n}`),
    glitchRng: seededRng(`${secret}:${date}:glitch`),
  };
}

/** Reached the target first (fastest on top), then the highest balance. */
export function compareEntries(a: DailyEntry, b: DailyEntry): number {
  if (a.won !== b.won) return a.won ? -1 : 1;
  return a.won ? a.timeMs - b.timeMs || b.balance - a.balance : b.balance - a.balance || a.timeMs - b.timeMs;
}

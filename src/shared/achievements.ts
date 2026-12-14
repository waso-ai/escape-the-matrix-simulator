/**
 * Achievements. They count in solo, co-op and the daily challenge and stay for good, even when
 * a new solo game is started. Pure: `trackAchievements(states, event)` returns the new states.
 */
import { GAME_META, type GameId } from './games.ts';
import { ESCAPE_LEVEL_INDEX } from './levels.ts';
import type { RoundData } from './rounds.ts';

export type PlayMode = 'solo' | 'coop' | 'daily';

export type AchievementEvent =
  /** One of my own rounds is over. `allIn`: the stake was everything I had, `glitch`: started during an event. */
  | { type: 'round'; game: GameId; wager: number; returned: number; data: RoundData; allIn: boolean; glitch: boolean }
  | { type: 'level'; mode: PlayMode; won: boolean; levelIndex: number; red: boolean; minBalance: number; timeUsedMs: number; players: number }
  | { type: 'daily'; rank: number; won: boolean }
  | { type: 'quest' }
  | { type: 'cosmetics'; owned: number };

export interface AchievementState {
  progress: number;
  done: boolean;
  seen?: string[];
}
export type AchievementStates = Record<string, AchievementState>;

export interface Achievement {
  id: string;
  title: string;
  description: string;
  goal: number;
  /** Cosmetic that comes with it ("skin:gold"). */
  unlocks?: string;
  /** Steps an event adds; `set` raises the progress to a value, `see` counts distinct things. */
  on: (e: AchievementEvent) => number | { set: number } | { see: string };
}

type Round = Extract<AchievementEvent, { type: 'round' }>;
type Level = Extract<AchievementEvent, { type: 'level' }>;
const round = (f: (e: Round) => boolean) => (e: AchievementEvent) => (e.type === 'round' && f(e) ? 1 : 0);
/** Levels of the ladder (solo and co-op). */
const level = (f: (e: Level) => boolean) => (e: AchievementEvent) => (e.type === 'level' && e.won && e.mode !== 'daily' && f(e) ? 1 : 0);
const multi = (x: number) => round((e) => e.returned >= e.wager * x);

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-win', title: 'Anfängerglück', description: 'Gewinne deine erste Runde.', goal: 1, on: round((e) => e.returned > e.wager) },
  { id: 'level-1', title: 'Erstes Level geschafft', description: 'Schließe ein Level ab.', goal: 1, unlocks: 'title:doubter', on: level(() => true) },
  { id: 'level-4', title: 'Codeleser', description: 'Schließe Level 4 ab.', goal: 1, unlocks: 'table:matrix', on: level((e) => e.levelIndex === 3) },
  { id: 'legend', title: 'Entkommen', description: 'Schließe Level 6 ab und verlasse die Simulation.', goal: 1, unlocks: 'skin:code', on: level((e) => e.levelIndex === ESCAPE_LEVEL_INDEX) },
  { id: 'restart', title: 'Da capo', description: 'Schließe ein Level nach dem Neustart der Simulation ab.', goal: 1, unlocks: 'title:legend', on: level((e) => e.levelIndex > ESCAPE_LEVEL_INDEX) },
  { id: 'red-3', title: 'Keine zweite Chance', description: 'Schließe Level 3 mit der roten Pille ab.', goal: 1, on: level((e) => e.red && e.levelIndex === 2) },
  { id: 'red-legend', title: 'Rote Pille: Legend erreicht', description: 'Schließe Level 6 mit der roten Pille ab.', goal: 1, unlocks: 'skin:redpill', on: level((e) => e.red && e.levelIndex === ESCAPE_LEVEL_INDEX) },
  { id: 'comeback', title: 'Auferstanden', description: 'Gewinne ein Level, nachdem du unter 10 Coins gefallen bist.', goal: 1, unlocks: 'skin:ghost', on: level((e) => e.minBalance < 10) },
  { id: 'fast-60', title: 'Eine Minute', description: 'Schließe ein Level in unter 60 Sekunden ab.', goal: 1, on: level((e) => e.timeUsedMs < 60_000) },
  { id: 'levels-10', title: 'Routinier', description: 'Schließe 10 Level ab.', goal: 10, on: level(() => true) },
  { id: 'rounds-100', title: 'Hundert Runden', description: 'Spiele 100 Runden.', goal: 100, on: round(() => true) },
  { id: 'rounds-1000', title: 'Tausend Runden', description: 'Spiele 1.000 Runden.', goal: 1000, unlocks: 'table:onyx', on: round(() => true) },
  { id: 'all-games', title: 'Einmal alles', description: 'Spiele jedes der zehn Spiele.', goal: GAME_META.length, on: (e) => (e.type === 'round' ? { see: e.game } : 0) },
  { id: 'blackjack-10', title: '10 Blackjacks', description: 'Bekomme zehnmal einen Blackjack auf die Hand.', goal: 10, unlocks: 'title:cards', on: round((e) => e.data.game === 'blackjack' && e.data.outcome === 'blackjack') },
  { id: 'win-25', title: 'Großer Treffer', description: 'Gewinne in einer Runde das 25-Fache deines Einsatzes.', goal: 1, on: multi(25) },
  { id: 'win-100', title: 'Jackpot', description: 'Gewinne in einer Runde das 100-Fache deines Einsatzes.', goal: 1, unlocks: 'skin:gold', on: multi(100) },
  { id: 'crash-10', title: 'Nerven aus Stahl', description: 'Steig bei Crash bei ×10 oder höher aus.', goal: 1, unlocks: 'title:pilot', on: round((e) => e.data.game === 'crash' && (e.data.cashedAt ?? 0) >= 10) },
  { id: 'mines-10', title: 'Minenräumer', description: 'Decke bei Mines 10 Felder auf und steig rechtzeitig aus.', goal: 1, on: round((e) => e.data.game === 'mines' && e.data.hit === null && e.data.revealed.length >= 10) },
  { id: 'hilo-5', title: 'Hellseher', description: 'Liege bei Higher or Lower fünfmal hintereinander richtig und nimm den Gewinn mit.', goal: 1, on: round((e) => e.data.game === 'hilo' && e.data.steps >= 5 && e.returned > e.wager) },
  { id: 'all-in', title: 'Alles auf eine Karte', description: 'Setze mindestens 100 Coins, dein ganzes Guthaben, und gewinne.', goal: 1, unlocks: 'title:allin', on: round((e) => e.allIn && e.wager >= 100 && e.returned > e.wager) },
  { id: 'glitch-10', title: 'Fehler im System', description: 'Gewinne 10 Runden während eines Glitches.', goal: 10, unlocks: 'title:hunter', on: round((e) => e.glitch && e.returned > e.wager) },
  { id: 'coop-1', title: 'Gemeinsam stärker', description: 'Schließe ein Level im Koop ab.', goal: 1, on: level((e) => e.mode === 'coop') },
  { id: 'coop-4', title: 'Volles Haus', description: 'Schließe ein Level zu viert ab.', goal: 1, unlocks: 'title:team', on: level((e) => e.mode === 'coop' && e.players >= 4) },
  { id: 'daily-5', title: 'Tagesgeschäft', description: 'Schließe 5 gewertete Tages-Challenges ab.', goal: 5, on: (e) => (e.type === 'daily' ? 1 : 0) },
  { id: 'daily-top10', title: 'Tages-Challenge Top 10', description: 'Erreiche das Ziel der Tages-Challenge und lande unter den besten 10.', goal: 1, on: (e) => (e.type === 'daily' && e.won && e.rank <= 10 ? 1 : 0) },
  { id: 'daily-1', title: 'Platz 1', description: 'Erreiche das Ziel der Tages-Challenge und übernimm Platz 1.', goal: 1, unlocks: 'title:daily', on: (e) => (e.type === 'daily' && e.won && e.rank === 1 ? 1 : 0) },
  { id: 'quests-15', title: 'Auftrag erledigt', description: 'Erfülle 15 Quests.', goal: 15, on: (e) => (e.type === 'quest' ? 1 : 0) },
  { id: 'collector', title: 'Garderobe', description: 'Besitze 12 Skins, Tischdesigns und Titel.', goal: 12, unlocks: 'title:one', on: (e) => (e.type === 'cosmetics' ? { set: e.owned } : 0) },
];

export const ACHIEVEMENT_BY_COSMETIC: Record<string, Achievement> = Object.fromEntries(ACHIEVEMENTS.filter((a) => a.unlocks).map((a) => [a.unlocks!, a]));

export function trackAchievements(states: AchievementStates, event: AchievementEvent): { states: AchievementStates; unlocked: Achievement[] } {
  let next = states;
  const unlocked: Achievement[] = [];
  for (const a of ACHIEVEMENTS) {
    const cur = states[a.id] ?? { progress: 0, done: false };
    if (cur.done) continue;
    const step = a.on(event);
    let progress = cur.progress;
    let seen = cur.seen;
    if (typeof step === 'number') progress += step;
    else if ('set' in step) progress = Math.max(progress, step.set);
    else if (!seen?.includes(step.see)) {
      seen = [...(seen ?? []), step.see];
      progress = seen.length;
    }
    if (progress === cur.progress) continue;
    const done = progress >= a.goal;
    next = { ...next, [a.id]: { progress: Math.min(progress, a.goal), done, ...(seen && !done ? { seen } : {}) } };
    if (done) unlocked.push(a);
  }
  return { states: next, unlocked };
}

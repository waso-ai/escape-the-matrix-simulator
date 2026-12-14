/**
 * Quest system — pure, shared by client (singleplayer) and server (co-op).
 * Quests react to events produced by the run engine and pay out Tokens.
 */
import { GAME_BY_ID, type GameId } from './games.ts';

export type QuestTier = 'easy' | 'medium' | 'hard' | 'coop' | 'level';

export type QuestEvent =
  | { type: 'round'; game: GameId; wager: number; returned: number }
  | { type: 'balance'; balance: number; startCapital: number }
  | {
      type: 'levelComplete';
      levelIndex: number;
      timeUsedMs: number;
      timeLimitMs: number;
      startCapital: number;
      minBalance: number;
    }
  | { type: 'levelFailed' };

type QuestKind =
  | 'playGame'
  | 'winGame'
  | 'reachBalance'
  | 'winStreak'
  | 'levelRatio'
  | 'fastLevel'
  | 'distinctGames'
  | 'levelStreak'
  | 'bigWin'
  | 'gameMulti'
  | 'safeLevel'
  | 'roundsTotal'
  | 'netWin'
  | 'completeLevel'
  | 'levelWithTime';

export interface QuestDef {
  id: string;
  tier: QuestTier;
  kind: QuestKind;
  title: string;
  description: string;
  goal: number;
  reward: number;
  game?: GameId;
  /** Extra parameter (e.g. max loss % for safeLevel, remaining seconds for levelWithTime). */
  param?: number;
}

export interface QuestState {
  progress: number;
  done: boolean;
  /** For distinctGames. */
  seen?: string[];
}

export type QuestStates = Record<string, QuestState>;

const q = (d: QuestDef) => d;

export const SOLO_QUESTS: QuestDef[] = [
  // Easy
  q({ id: 'e-slots5', tier: 'easy', kind: 'playGame', game: 'slots', goal: 5, reward: 2, title: 'Walzen-Neuling', description: 'Spiele 5 Runden Slots.' }),
  q({ id: 'e-coin5', tier: 'easy', kind: 'playGame', game: 'coinflip', goal: 5, reward: 2, title: 'Münzwerfer', description: 'Spiele 5 Runden Coinflip.' }),
  q({ id: 'e-roul3', tier: 'easy', kind: 'playGame', game: 'roulette', goal: 3, reward: 3, title: 'Rien ne va plus', description: 'Spiele 3 Runden Roulette.' }),
  q({ id: 'e-bjwin', tier: 'easy', kind: 'winGame', game: 'blackjack', goal: 1, reward: 3, title: 'Dealer geschlagen', description: 'Gewinne eine Blackjack-Runde.' }),
  q({ id: 'e-bal400', tier: 'easy', kind: 'reachBalance', goal: 400, reward: 3, title: 'Volle Taschen', description: 'Erreiche einen Kontostand von 400 Coins.' }),
  q({ id: 'e-rounds25', tier: 'easy', kind: 'roundsTotal', goal: 25, reward: 3, title: 'Stammgast', description: 'Spiele insgesamt 25 Runden.' }),
  q({ id: 'e-hilo3', tier: 'easy', kind: 'playGame', game: 'hilo', goal: 3, reward: 3, title: 'Kartenleser', description: 'Spiele 3 Runden Higher or Lower.' }),
  q({ id: 'e-wheel3', tier: 'easy', kind: 'playGame', game: 'wheel', goal: 3, reward: 3, title: 'Dreh am Rad', description: 'Spiele 3 Runden Glücksrad.' }),
  q({ id: 'e-bal3000', tier: 'easy', kind: 'reachBalance', goal: 3000, reward: 4, title: 'Dicke Brieftasche', description: 'Erreiche einen Kontostand von 3.000 Coins.' }),
  // Medium
  q({ id: 'm-streak3', tier: 'medium', kind: 'winStreak', goal: 3, reward: 5, title: 'Heiße Hand', description: 'Gewinne 3 Runden hintereinander.' }),
  q({ id: 'm-ratio150', tier: 'medium', kind: 'levelRatio', goal: 150, reward: 5, title: 'Anderthalbfach', description: 'Erreiche in einem Level 150 % deines Startkapitals.' }),
  q({ id: 'm-fast180', tier: 'medium', kind: 'fastLevel', goal: 1, param: 180, reward: 7, title: 'Sprinter', description: 'Schließe ein Level innerhalb von 3 Minuten ab.' }),
  q({ id: 'm-distinct5', tier: 'medium', kind: 'distinctGames', goal: 5, reward: 6, title: 'Casino-Tourist', description: 'Spiele 5 unterschiedliche Casino-Games.' }),
  q({ id: 'm-streak5', tier: 'medium', kind: 'winStreak', goal: 5, reward: 8, title: 'Unaufhaltsam', description: 'Gewinne 5 Runden hintereinander.' }),
  q({ id: 'm-plinko10', tier: 'medium', kind: 'playGame', game: 'plinko', goal: 10, reward: 6, title: 'Schwerkraft', description: 'Lass 10 Plinko-Kugeln fallen.' }),
  q({ id: 'm-crash3', tier: 'medium', kind: 'gameMulti', game: 'crash', param: 3, goal: 1, reward: 6, title: 'Raketenpilot', description: 'Steig bei Crash mit mindestens ×3 aus.' }),
  // Hard
  q({ id: 'h-lstreak3', tier: 'hard', kind: 'levelStreak', goal: 3, reward: 14, title: 'Siegesserie', description: 'Schließe 3 Level hintereinander erfolgreich ab.' }),
  q({ id: 'h-big10', tier: 'hard', kind: 'bigWin', goal: 1, param: 10, reward: 10, title: 'Volltreffer', description: 'Gewinne in einer Runde mindestens das 10-Fache deines Einsatzes.' }),
  q({ id: 'h-safe', tier: 'hard', kind: 'safeLevel', goal: 1, param: 20, reward: 12, title: 'Eiserne Nerven', description: 'Schließe ein Level ab, ohne jemals unter 80 % deines Startkapitals zu fallen.' }),
  q({ id: 'h-big50', tier: 'hard', kind: 'bigWin', goal: 1, param: 50, reward: 15, title: 'Jackpot-Jäger', description: 'Gewinne in einer Runde mindestens das 50-Fache deines Einsatzes.' }),
  q({ id: 'h-fast120', tier: 'hard', kind: 'fastLevel', goal: 1, param: 120, reward: 15, title: 'Blitzlicht', description: 'Schließe ein Level in unter 2 Minuten ab.' }),
];

export const COOP_QUESTS: QuestDef[] = [
  q({ id: 'c-net500', tier: 'coop', kind: 'netWin', goal: 500, reward: 5, title: 'Gemeinsame Kasse', description: 'Gewinnt gemeinsam 500 Coins (Summe aller Gewinne).' }),
  q({ id: 'c-rounds10', tier: 'coop', kind: 'roundsTotal', goal: 10, reward: 3, title: 'Teamwork', description: 'Spielt gemeinsam 10 Runden.' }),
  q({ id: 'c-level1', tier: 'coop', kind: 'completeLevel', goal: 1, reward: 5, title: 'Ein Team, ein Ziel', description: 'Schließt ein Level erfolgreich ab.' }),
  q({ id: 'c-time60', tier: 'coop', kind: 'levelWithTime', goal: 1, param: 60, reward: 7, title: 'Ohne Zeitnot', description: 'Erreicht ein Levelziel mit mindestens 60 Sekunden Restzeit.' }),
  q({ id: 'c-distinct4', tier: 'coop', kind: 'distinctGames', goal: 4, reward: 5, title: 'Breit aufgestellt', description: 'Spielt zusammen 4 verschiedene Casino-Games.' }),
  q({ id: 'c-net5000', tier: 'coop', kind: 'netWin', goal: 5000, reward: 10, title: 'Bankraub', description: 'Gewinnt gemeinsam 5.000 Coins.' }),
  q({ id: 'c-rounds60', tier: 'coop', kind: 'roundsTotal', goal: 60, reward: 8, title: 'Dauerbrenner', description: 'Spielt gemeinsam 60 Runden.' }),
];

export const ALL_QUESTS = [...SOLO_QUESTS, ...COOP_QUESTS];
export const QUEST_BY_ID = Object.fromEntries(ALL_QUESTS.map((d) => [d.id, d])) as Record<string, QuestDef>;

/** Tokens for clearing level `levelIndex` (paid via the implicit "Levelziel" quest). */
export function levelQuestReward(levelIndex: number): number {
  return 3 + levelIndex * 2;
}

export function levelQuestDef(levelIndex: number, levelName: string): QuestDef {
  return {
    id: `level-${levelIndex}`,
    tier: 'level',
    kind: 'completeLevel',
    title: `Levelziel: ${levelName}`,
    description: 'Erreiche das Zielkapital vor Ablauf der Zeit.',
    goal: 1,
    reward: levelQuestReward(levelIndex),
  };
}

const SLOTS: Record<'easy' | 'medium' | 'hard', number> = { easy: 2, medium: 2, hard: 1 };

/**
 * Currently active solo quests: first unfinished quests of each tier whose game
 * (if any) is already unlocked.
 */
export function activeSoloQuests(states: QuestStates, highestLevelIndex: number): QuestDef[] {
  const out: QuestDef[] = [];
  const playable = (d: QuestDef) => !d.game || GAME_BY_ID[d.game].unlockLevel <= highestLevelIndex;
  for (const tier of ['easy', 'medium', 'hard'] as const) {
    out.push(...SOLO_QUESTS.filter((d) => d.tier === tier && !states[d.id]?.done && playable(d)).slice(0, SLOTS[tier]));
  }
  return out;
}

/** The red pill: a failed level sends you back to level 1, but every quest pays more. */
export const RED_PILL_TOKEN_PCT = 50;

/** Token bonus from upgrades and the red pill together. */
export function tokenPct(fx: { questTokenPct: number }, redPill: boolean): number {
  return fx.questTokenPct + (redPill ? RED_PILL_TOKEN_PCT : 0);
}

export function rewardWithBonus(base: number, questTokenPct: number): number {
  return Math.round(base * (1 + questTokenPct / 100));
}

function advance(def: QuestDef, s: QuestState, e: QuestEvent): QuestState {
  const set = (progress: number): QuestState => ({ ...s, progress: Math.min(def.goal, progress), done: progress >= def.goal });
  switch (def.kind) {
    case 'playGame':
      return e.type === 'round' && e.game === def.game ? set(s.progress + 1) : s;
    case 'winGame':
      return e.type === 'round' && e.game === def.game && e.returned > e.wager ? set(s.progress + 1) : s;
    case 'roundsTotal':
      return e.type === 'round' ? set(s.progress + 1) : s;
    case 'reachBalance':
      return e.type === 'balance' ? set(Math.max(s.progress, e.balance)) : s;
    case 'winStreak':
      if (e.type !== 'round') return s;
      if (e.returned > e.wager) return set(s.progress + 1);
      if (e.returned < e.wager) return { ...s, progress: 0 };
      return s;
    case 'levelRatio':
      return e.type === 'balance' && e.startCapital > 0 ? set(Math.max(s.progress, Math.floor((e.balance / e.startCapital) * 100))) : s;
    case 'fastLevel':
      return e.type === 'levelComplete' && e.timeUsedMs <= (def.param ?? 180) * 1000 ? set(def.goal) : s;
    case 'distinctGames': {
      if (e.type !== 'round') return s;
      const seen = new Set(s.seen ?? []);
      seen.add(e.game);
      return { ...set(seen.size), seen: [...seen] };
    }
    case 'levelStreak':
      if (e.type === 'levelComplete') return set(s.progress + 1);
      if (e.type === 'levelFailed') return { ...s, progress: 0 };
      return s;
    case 'bigWin':
      return e.type === 'round' && e.wager > 0 && e.returned >= e.wager * (def.param ?? 10) ? set(def.goal) : s;
    case 'gameMulti':
      return e.type === 'round' && e.game === def.game && e.wager > 0 && e.returned >= e.wager * (def.param ?? 2) ? set(def.goal) : s;
    case 'safeLevel':
      return e.type === 'levelComplete' && e.minBalance >= e.startCapital * (1 - (def.param ?? 20) / 100) ? set(def.goal) : s;
    case 'netWin':
      return e.type === 'round' && e.returned > e.wager ? set(s.progress + (e.returned - e.wager)) : s;
    case 'completeLevel':
      return e.type === 'levelComplete' ? set(s.progress + 1) : s;
    case 'levelWithTime':
      return e.type === 'levelComplete' && e.timeLimitMs - e.timeUsedMs >= (def.param ?? 60) * 1000 ? set(def.goal) : s;
  }
}

/**
 * Feed one event into the given quests. Returns the new states and the quests that
 * were completed by this event (each quest completes exactly once).
 */
export function applyQuestEvent(defs: QuestDef[], states: QuestStates, event: QuestEvent): { states: QuestStates; completed: QuestDef[] } {
  const next: QuestStates = { ...states };
  const completed: QuestDef[] = [];
  for (const def of defs) {
    const cur = states[def.id] ?? { progress: 0, done: false };
    if (cur.done) continue;
    const upd = advance(def, cur, event);
    if (upd !== cur) next[def.id] = upd;
    if (upd.done) completed.push(def);
  }
  return { states: next, completed };
}

export function questGameLabel(def: QuestDef): string | null {
  return def.game ? GAME_BY_ID[def.game].name : null;
}

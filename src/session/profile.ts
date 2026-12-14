/** The saved solo profile: its shape, a fresh one, and the migration of older saves. Pure, so it can be tested. */
import { ACHIEVEMENTS, ACHIEVEMENT_BY_COSMETIC, type AchievementStates } from '../shared/achievements.ts';
import { CATALOG, DEFAULT_LOOK, cleanLook, cosmeticKey, type CosmeticKind, type Look } from '../shared/cosmetics.ts';
import { GAME_META, type GameId } from '../shared/games.ts';
import { ESCAPE_LEVEL_INDEX } from '../shared/levels.ts';
import type { QuestStates } from '../shared/quests.ts';
import { upgradeRun, type RunState } from '../shared/run.ts';
import type { ConsumableStock, OwnedUpgrades } from '../shared/upgrades.ts';

export interface Settings {
  sound: boolean;
  fastAnimations: boolean;
}

export interface Stats {
  rounds: number;
  wagered: number;
  returned: number;
  biggestWin: number;
  levelsCleared: number;
  levelsFailed: number;
}

export interface Profile {
  version: 2;
  levelIndex: number;
  highestLevelIndex: number;
  tokens: number;
  tokensEarned: number;
  upgrades: OwnedUpgrades;
  stock: ConsumableStock;
  quests: QuestStates;
  seenUnlocks: GameId[];
  stats: Stats;
  settings: Settings;
  /** Active level attempt (paused while in the menu / after a reload). */
  run: RunState | null;
  /** Hardcore mode: a failed level restarts at level 1. */
  hardcore: boolean;
  /** Highest level cleared in hardcore mode. */
  hardcoreBest: number;
  /** The guided tour was finished or skipped. */
  tutorialDone: boolean;
  /** The story intro was shown (or skipped). */
  introSeen: boolean;
  achievements: AchievementStates;
  /** Cosmetics bought with tokens ("skin:neon"). */
  bought: string[];
  look: Look;
}

export function freshProfile(settings?: Settings): Profile {
  return {
    version: 2,
    levelIndex: 0,
    highestLevelIndex: 0,
    tokens: 0,
    tokensEarned: 0,
    upgrades: {},
    stock: {},
    quests: {},
    seenUnlocks: GAME_META.filter((g) => g.unlockLevel === 0).map((g) => g.id),
    stats: { rounds: 0, wagered: 0, returned: 0, biggestWin: 0, levelsCleared: 0, levelsFailed: 0 },
    settings: settings ?? { sound: true, fastAnimations: false },
    run: null,
    hardcore: false,
    hardcoreBest: 0,
    tutorialDone: false,
    introSeen: false,
    achievements: {},
    bought: [],
    look: DEFAULT_LOOK,
  };
}

const played = (p: Partial<Profile>) => (p.stats?.rounds ?? 0) > 0 || (p.highestLevelIndex ?? 0) > 0;

/** What an older save already proves counts for the achievements right away. */
function backfill(p: Profile): AchievementStates {
  const out: AchievementStates = {};
  const set = (id: string, progress: number) => {
    const goal = ACHIEVEMENTS.find((a) => a.id === id)!.goal;
    if (progress > 0) out[id] = { progress: Math.min(progress, goal), done: progress >= goal };
  };
  const best = Math.max(p.highestLevelIndex, p.hardcoreBest);
  set('first-win', p.stats.biggestWin > 0 ? 1 : 0);
  set('level-1', p.stats.levelsCleared);
  set('levels-10', p.stats.levelsCleared);
  set('level-4', best >= 4 ? 1 : 0);
  set('legend', best > ESCAPE_LEVEL_INDEX ? 1 : 0);
  set('restart', best > ESCAPE_LEVEL_INDEX + 1 ? 1 : 0);
  set('red-3', p.hardcoreBest >= 3 ? 1 : 0);
  set('red-legend', p.hardcoreBest > ESCAPE_LEVEL_INDEX ? 1 : 0);
  set('rounds-100', p.stats.rounds);
  set('rounds-1000', p.stats.rounds);
  set('quests-15', Object.values(p.quests).filter((q) => q.done).length);
  return out;
}

/** Turn whatever is in the storage into a complete profile. Anything unusable gives a fresh one. */
export function migrateProfile(raw: unknown): Profile {
  const p = raw as Profile | null;
  if (!p || typeof p !== 'object' || p.version !== 2 || typeof p.levelIndex !== 'number' || typeof p.tokens !== 'number') return freshProfile();
  const base = freshProfile();
  const merged: Profile = {
    ...base,
    ...p,
    highestLevelIndex: p.highestLevelIndex ?? p.levelIndex,
    stats: { ...base.stats, ...p.stats },
    settings: { ...base.settings, ...p.settings },
    quests: p.quests ?? {},
    // Profiles from before the tutorial existed: whoever has played doesn't need it.
    tutorialDone: p.tutorialDone ?? played(p),
    introSeen: p.introSeen ?? played(p),
    run: p.run && typeof p.run.balance === 'number' ? { ...upgradeRun(p.run), open: {} } : null, // open rounds are lost on reload
    bought: Array.isArray(p.bought) ? p.bought : [],
  };
  merged.achievements = p.achievements ?? backfill(merged);
  const look = cleanLook(p.look);
  merged.look = {
    skin: owns(merged, 'skin', look.skin) ? look.skin : DEFAULT_LOOK.skin,
    table: owns(merged, 'table', look.table) ? look.table : DEFAULT_LOOK.table,
    title: owns(merged, 'title', look.title) ? look.title : DEFAULT_LOOK.title,
  };
  return merged;
}

/** Free items, bought items and those that belong to an achievement already reached. */
export function owns(p: Pick<Profile, 'bought' | 'achievements'>, kind: CosmeticKind, id: string): boolean {
  const key = cosmeticKey(kind, id);
  if (p.bought.includes(key)) return true;
  const from = ACHIEVEMENT_BY_COSMETIC[key];
  if (from) return !!p.achievements[from.id]?.done;
  return CATALOG[kind].some((x) => x.id === id && !x.cost);
}

/** Owned cosmetics without the three everybody starts with. */
export function ownedCount(p: Pick<Profile, 'bought' | 'achievements'>): number {
  return (Object.keys(CATALOG) as CosmeticKind[]).reduce((n, kind) => n + CATALOG[kind].slice(1).filter((x) => owns(p, kind, x.id)).length, 0);
}

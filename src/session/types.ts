import type { GameId } from '../shared/games';
import type { LevelDefinition } from '../shared/levels';
import type { QuestDef } from '../shared/quests';
import type { RunState } from '../shared/run';

export interface FeedItem {
  id: string;
  ts: number;
  player: string;
  playerName: string;
  kind: 'win' | 'lose' | 'push' | 'info' | 'quest' | 'bonus';
  text: string;
  amount?: number;
  balance?: number;
}

export interface PlayerInfo {
  id: string;
  name: string;
  connected: boolean;
  game: GameId | null;
  ready: boolean;
  tokens: number;
}

export interface LevelSummary {
  id: number;
  won: boolean;
  failReason?: 'time' | 'bust';
  levelIndex: number;
  timeUsedMs: number;
  timeLimitMs: number;
  balance: number;
  target: number;
  startCapital: number;
  rounds: number;
  quests: { def: QuestDef; reward: number }[];
  tokensEarned: number;
  /** Hardcore mode: this failure sends the run back to level 1. */
  hardcoreReset?: boolean;
}

/** What every casino screen needs to know, regardless of single- or multiplayer. */
export interface CasinoView {
  mode: 'single' | 'multi';
  run: RunState;
  level: LevelDefinition;
  highestLevelIndex: number;
  me: string;
  players: PlayerInfo[];
  feed: FeedItem[];
  /** Hardcore mode: a failed level restarts the run at level 1. */
  hardcore: boolean;
}

/** The economy backend the games talk to. Implemented locally (solo) and over WebSocket (co-op). */
export interface CasinoSession {
  readonly mode: 'single' | 'multi';
  subscribe(listener: () => void): () => void;
  getView(): CasinoView;
  /** Live remaining time in ms (polled by the timer display). */
  getTimeLeft(): number;
  /** Debit the stake. Resolves to a transaction id, or null if the bet was rejected. */
  beginRound(game: GameId, wager: number): Promise<string | null>;
  raiseRound(tx: string, amount: number): Promise<boolean>;
  settleRound(tx: string, returned: number): void;
  setCurrentGame(game: GameId | null): void;
}

let txCounter = 0;
export function newTxId(prefix: string) {
  txCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${txCounter}-${Math.random().toString(36).slice(2, 8)}`;
}

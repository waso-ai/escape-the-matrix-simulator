import type { GameId } from '../shared/games';
import type { LevelDefinition } from '../shared/levels';
import type { QuestDef } from '../shared/quests';
import type { RoundAction, RoundInput, RoundView } from '../shared/rounds';
import type { RunState } from '../shared/run';

export interface FeedItem {
  id: string;
  ts: number;
  player: string;
  playerName: string;
  kind: 'win' | 'lose' | 'push' | 'info' | 'quest' | 'bonus' | 'chat';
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
  skin: string;
  title: string;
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
  /** The daily challenge: played on the server, but alone. */
  daily?: boolean;
}

/** The economy backend the games talk to. Implemented locally (solo) and over WebSocket (co-op). */
export interface CasinoSession {
  readonly mode: 'single' | 'multi';
  subscribe(listener: () => void): () => void;
  getView(): CasinoView;
  /** Live remaining time in ms (polled by the timer display). */
  getTimeLeft(): number;
  /** Live play clock in ms (runs on while time is frozen) — for the glitch countdown. */
  getPlayMs(): number;
  /** Start a round: debits the stake and decides it. Null if it was rejected. */
  play(input: RoundInput, wager: number): Promise<RoundView | null>;
  /** A decision in an open round (hit, reveal, cash out …). Null if it was rejected. */
  act(tx: string, action: RoundAction): Promise<RoundView | null>;
  /** The animation is over: credit the decided payout. */
  finish(tx: string): void;
  /** Called when a round ends by itself (Crash). */
  onRound(tx: string, cb: (view: RoundView) => void): () => void;
  setCurrentGame(game: GameId | null): void;
}

let txCounter = 0;
export function newTxId(prefix: string) {
  txCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${txCounter}-${Math.random().toString(36).slice(2, 8)}`;
}

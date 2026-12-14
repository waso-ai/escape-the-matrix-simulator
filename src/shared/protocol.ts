/** WebSocket protocol between the co-op client and the authoritative game server. */
import type { Look } from './cosmetics.ts';
import type { DailyBoard, DailyDef } from './daily.ts';
import type { GameId } from './games.ts';
import type { QuestDef, QuestStates } from './quests.ts';
import type { RoundAction, RoundInput, RoundView } from './rounds.ts';
import type { RunState } from './run.ts';
import type { EmoteId } from './team.ts';
import type { ConsumableStock, OwnedUpgrades } from './upgrades.ts';

export type RoomPhase = 'lobby' | 'playing' | 'summary' | 'shop';

export interface NetPlayer {
  id: string;
  name: string;
  connected: boolean;
  game: GameId | null;
  ready: boolean;
  tokens: number;
  /** Last known position on the casino floor (world units). */
  pos?: { x: number; y: number };
  /** Cosmetic ids from cosmetics.ts. */
  skin: string;
  title: string;
}

/** What the others see of me. */
export type NetLook = Pick<Look, 'skin' | 'title'>;

export interface NetFeedItem {
  id: string;
  ts: number;
  player: string;
  playerName: string;
  kind: 'win' | 'lose' | 'push' | 'info' | 'quest' | 'bonus' | 'chat';
  text: string;
  amount?: number;
  balance?: number;
}

export interface NetSummary {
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
  hardcoreReset?: boolean;
}

export interface NetProposal {
  key: string;
  name: string;
  cost: number;
  by: string;
  approvals: string[];
  rejections: string[];
  /** Yes votes needed right now (majority of the connected players). */
  needed: number;
}

export interface RoomSnapshot {
  code: string;
  phase: RoomPhase;
  hostId: string;
  players: NetPlayer[];
  levelIndex: number;
  highestLevelIndex: number;
  run: RunState | null;
  serverNow: number;
  feed: NetFeedItem[];
  upgrades: OwnedUpgrades;
  stock: ConsumableStock;
  quests: QuestStates;
  summary: NetSummary | null;
  proposal: NetProposal | null;
  /** Hardcore mode: a failed level sends the team back to level 1. */
  hardcore: boolean;
  /** Highest level number cleared in hardcore mode in this room. */
  hardcoreBest: number;
  /** Set when this "room" is one player's attempt at the daily challenge. */
  daily: { def: DailyDef; ranked: boolean } | null;
}

export type ClientMsg =
  | { t: 'create'; name: string; v: number; look: NetLook }
  | { t: 'join'; code: string; name: string; v: number; look: NetLook }
  | { t: 'look'; look: NetLook }
  | { t: 'rejoin'; code: string; playerId: string; secret: string; v: number; fresh?: boolean }
  /** Start the daily challenge (scored if the name still has its attempt today). */
  | { t: 'daily'; name: string; v: number }
  /** Ask for today's challenge and leaderboard. */
  | { t: 'board'; name: string; v: number }
  | { t: 'leave' }
  | { t: 'ready'; ready: boolean }
  /** Clients only send stake and decisions — the server decides every outcome. */
  | { t: 'play'; req: string; tx: string; wager: number; input: RoundInput }
  | { t: 'act'; req: string; tx: string; action: RoundAction }
  /** The client has shown the result; the server credits what it decided itself. */
  | { t: 'finish'; tx: string }
  | { t: 'game'; game: GameId | null }
  | { t: 'continue' }
  | { t: 'propose'; key: string }
  | { t: 'respond'; accept: boolean }
  | { t: 'pos'; x: number; y: number }
  /** Quick chat: only the fixed messages from team.ts. */
  | { t: 'emote'; e: EmoteId }
  | { t: 'hardcore'; on: boolean };

export type ServerMsg =
  | { t: 'welcome'; code: string; playerId: string; secret: string }
  | { t: 'state'; room: RoomSnapshot }
  | { t: 'ack'; req: string; ok: boolean; reason?: string; round?: RoundView }
  /** A round ended by itself (Crash). */
  | { t: 'round'; round: RoundView }
  /** Lightweight avatar movement relay (no full snapshot). */
  | { t: 'pos'; id: string; x: number; y: number }
  | { t: 'emote'; id: string; e: EmoteId }
  | { t: 'board'; board: DailyBoard }
  | { t: 'error'; message: string; fatal?: boolean };

export const WS_PATH = '/ws';
/** Page and server must speak the same version (Vercel and Render deploy separately). */
export const PROTOCOL_VERSION = 2;

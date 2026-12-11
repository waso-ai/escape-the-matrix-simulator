/**
 * Run engine: the rules of one timed level attempt. Pure and deterministic
 * (randomness is injected), used by the singleplayer store and by the multiplayer
 * server, so both modes follow exactly the same economy.
 *
 * Money flow: bet() debits the stake immediately, raise() adds stake to an open round,
 * settle() credits the payout once. Every transaction id can be settled only once.
 */
import { GAME_BY_ID, type GameId } from './games.ts';
import { LEVEL_TIME_MS, getLevel } from './levels.ts';
import type { QuestEvent } from './quests.ts';
import type { Effects } from './upgrades.ts';

export type RunStatus = 'ready' | 'running' | 'won' | 'failed';

export interface OpenRound {
  wager: number;
  game: GameId;
  player: string;
}

export interface RunState {
  levelIndex: number;
  status: RunStatus;
  failReason?: 'time' | 'bust';
  balance: number;
  /** Effective start capital (including upgrades and lucky bonus). */
  startCapital: number;
  baseStartCapital: number;
  luckyBonus: number;
  target: number;
  minBet: number;
  timeLimitMs: number;
  elapsedMs: number;
  open: Record<string, OpenRound>;
  /** Recently settled transaction ids — guards against double payouts. */
  closed: string[];
  minBalance: number;
  maxBalance: number;
  rounds: number;
  winStreak: number;
  cashbackTotal: number;
  streakBonusTotal: number;
}

export function createRun(levelIndex: number, fx: Effects, rand: () => number): RunState {
  const level = getLevel(levelIndex);
  const boosted = Math.floor(level.startCapital * (1 + fx.startBonusPct / 100));
  const lucky = fx.luckyMaxPct > 0 ? Math.floor(level.startCapital * ((fx.luckyMaxPct / 3 + rand() * (fx.luckyMaxPct * (2 / 3))) / 100)) : 0;
  const start = boosted + lucky;
  return {
    levelIndex,
    status: 'ready',
    balance: start,
    startCapital: start,
    baseStartCapital: level.startCapital,
    luckyBonus: lucky,
    target: level.target,
    minBet: level.minBet,
    timeLimitMs: LEVEL_TIME_MS + fx.bonusTimeMs,
    elapsedMs: 0,
    open: {},
    closed: [],
    minBalance: start,
    maxBalance: start,
    rounds: 0,
    winStreak: 0,
    cashbackTotal: 0,
    streakBonusTotal: 0,
  };
}

export function startRun(run: RunState): RunState {
  return run.status === 'ready' ? { ...run, status: 'running' } : run;
}

export function openWagerOf(run: RunState, player?: string): number {
  return Object.values(run.open)
    .filter((r) => player === undefined || r.player === player)
    .reduce((a, r) => a + r.wager, 0);
}

export type BetResult = { ok: true; run: RunState } | { ok: false; reason: string };

export function placeBet(run: RunState, tx: string, wager: number, game: GameId, player: string): BetResult {
  if (run.open[tx]) return { ok: true, run }; // idempotent retry
  if (run.closed.includes(tx)) return { ok: false, reason: 'Transaktion bereits abgeschlossen' };
  if (run.status !== 'running') return { ok: false, reason: 'Kein aktives Level' };
  if (!Number.isInteger(wager) || wager <= 0) return { ok: false, reason: 'Ungültiger Einsatz' };
  if (wager < run.minBet) return { ok: false, reason: `Mindesteinsatz: ${run.minBet}` };
  if (wager > run.balance) return { ok: false, reason: 'Nicht genug Coins' };
  const balance = run.balance - wager;
  return {
    ok: true,
    run: { ...run, balance, minBalance: Math.min(run.minBalance, balance), open: { ...run.open, [tx]: { wager, game, player } } },
  };
}

export function raiseBet(run: RunState, tx: string, amount: number): BetResult {
  const round = run.open[tx];
  if (!round || run.status !== 'running') return { ok: false, reason: 'Runde nicht aktiv' };
  if (!Number.isInteger(amount) || amount <= 0 || amount > run.balance) return { ok: false, reason: 'Nicht genug Coins' };
  const balance = run.balance - amount;
  return {
    ok: true,
    run: {
      ...run,
      balance,
      minBalance: Math.min(run.minBalance, balance),
      open: { ...run.open, [tx]: { ...round, wager: round.wager + amount } },
    },
  };
}

export interface SettleOutcome {
  run: RunState;
  ok: boolean;
  wager: number;
  returned: number;
  cashback: number;
  streakBonus: number;
  game?: GameId;
  player?: string;
  events: QuestEvent[];
}

export function settleBet(run: RunState, tx: string, returnedRaw: number, fx: Effects): SettleOutcome {
  const round = run.open[tx];
  const empty: SettleOutcome = { run, ok: false, wager: 0, returned: 0, cashback: 0, streakBonus: 0, events: [] };
  if (!round) return empty;
  const { [tx]: _, ...rest } = run.open;
  const closed = [...run.closed.slice(-199), tx];
  if (run.status !== 'running') return { ...empty, run: { ...run, open: rest, closed } }; // level already over → voided

  const cap = Math.floor(round.wager * GAME_BY_ID[round.game].maxMultiplier);
  const returned = Math.max(0, Math.min(cap, Math.floor(Number.isFinite(returnedRaw) ? returnedRaw : 0)));
  const cashback = returned < round.wager ? Math.floor(((round.wager - returned) * fx.cashbackPct) / 100) : 0;

  let winStreak = run.winStreak;
  if (returned > round.wager) winStreak += 1;
  else if (returned < round.wager) winStreak = 0;
  const streakBonus = fx.streakBonusPct > 0 && returned > round.wager && winStreak > 0 && winStreak % 3 === 0
    ? Math.floor((run.baseStartCapital * fx.streakBonusPct) / 100)
    : 0;

  const balance = run.balance + returned + cashback + streakBonus;
  const next: RunState = {
    ...run,
    open: rest,
    closed,
    balance,
    maxBalance: Math.max(run.maxBalance, balance),
    rounds: run.rounds + 1,
    winStreak,
    cashbackTotal: run.cashbackTotal + cashback,
    streakBonusTotal: run.streakBonusTotal + streakBonus,
  };
  const events: QuestEvent[] = [
    { type: 'round', game: round.game, wager: round.wager, returned },
    { type: 'balance', balance, startCapital: run.startCapital },
  ];
  const ended = checkEnd(next);
  events.push(...ended.events);
  return { run: ended.run, ok: true, wager: round.wager, returned, cashback, streakBonus, game: round.game, player: round.player, events };
}

/** Advance the clock (singleplayer) — returns a failed run once time is up. */
export function tickRun(run: RunState, deltaMs: number): { run: RunState; events: QuestEvent[] } {
  if (run.status !== 'running') return { run, events: [] };
  return setElapsed(run, run.elapsedMs + deltaMs);
}

export function setElapsed(run: RunState, elapsedMs: number): { run: RunState; events: QuestEvent[] } {
  if (run.status !== 'running') return { run, events: [] };
  const next = { ...run, elapsedMs: Math.min(elapsedMs, run.timeLimitMs) };
  if (next.elapsedMs >= next.timeLimitMs) {
    return { run: { ...next, status: 'failed', failReason: 'time', open: {} }, events: [{ type: 'levelFailed' }] };
  }
  return { run: next, events: [] };
}

/** Win if the target is reached; fail if broke with no open rounds. */
export function checkEnd(run: RunState): { run: RunState; events: QuestEvent[] } {
  if (run.status !== 'running') return { run, events: [] };
  if (run.balance >= run.target) {
    return {
      run: { ...run, status: 'won', open: {} },
      events: [
        {
          type: 'levelComplete',
          levelIndex: run.levelIndex,
          timeUsedMs: run.elapsedMs,
          timeLimitMs: run.timeLimitMs,
          startCapital: run.startCapital,
          minBalance: run.minBalance,
        },
      ],
    };
  }
  if (run.balance < run.minBet && Object.keys(run.open).length === 0) {
    return { run: { ...run, status: 'failed', failReason: 'bust' }, events: [{ type: 'levelFailed' }] };
  }
  return { run, events: [] };
}

export function timeLeftMs(run: RunState): number {
  return Math.max(0, run.timeLimitMs - run.elapsedMs);
}

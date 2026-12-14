/**
 * Run engine: the rules of one timed level attempt. Pure and deterministic
 * (randomness is injected), used by the singleplayer store and by the multiplayer
 * server, so both modes follow exactly the same economy.
 *
 * Money flow: bet() debits the stake immediately, raise() adds stake to an open round,
 * settle() credits the payout once. Every transaction id can be settled only once.
 */
import { GAME_BY_ID, GAME_META, type GameId } from './games.ts';
import { advanceClock, firstGlitchAt, glitchBonus, isActive, type ActiveGlitch, type GlitchClock } from './glitch.ts';
import { LEVEL_TIME_MS } from './levels.ts';
import type { QuestEvent } from './quests.ts';
import { cryptoRng, type Rng } from './rng.ts';
import { getTeamLevel } from './team.ts';
import type { Effects } from './upgrades.ts';

export type RunStatus = 'ready' | 'running' | 'won' | 'failed';

export interface OpenRound {
  wager: number;
  game: GameId;
  player: string;
  /** The glitch that was active when the round started. */
  glitch?: ActiveGlitch;
}

export interface RunState extends GlitchClock {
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
  /** Sum of all glitch bonuses and the last one (so the UI can show it). */
  glitchTotal: number;
  lastGlitchBonus: { n: number; amount: number } | null;
  /** Id of the 'refund' glitch that has already been used up. */
  refundedGlitch: number;
}

export function createRun(levelIndex: number, fx: Effects, rand: () => number, players = 1): RunState {
  const level = getTeamLevel(levelIndex, players);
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
    playMs: 0,
    glitch: null,
    nextGlitchAt: null,
    glitchCount: 0,
    glitchTotal: 0,
    lastGlitchBonus: null,
    refundedGlitch: 0,
  };
}

/** Runs saved before the glitch events existed get the missing fields. */
export function upgradeRun(run: RunState): RunState {
  if (typeof run.playMs === 'number') return run;
  return { ...run, playMs: run.elapsedMs, glitch: null, nextGlitchAt: run.elapsedMs + firstGlitchAt(cryptoRng), glitchCount: 0, glitchTotal: 0, lastGlitchBonus: null, refundedGlitch: 0 };
}

/** Start the level. With `glitchRng` the first glitch event is scheduled, without it there are none. */
export function startRun(run: RunState, glitchRng?: Rng): RunState {
  if (run.status !== 'ready') return run;
  return { ...run, status: 'running', nextGlitchAt: glitchRng ? firstGlitchAt(glitchRng) : null };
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
    run: { ...run, balance, minBalance: Math.min(run.minBalance, balance), open: { ...run.open, [tx]: { wager, game, player, ...(isActive(run.glitch, run.playMs) ? { glitch: run.glitch } : {}) } } },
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
  /** Extra coins from a glitch event (negative: halved win). */
  glitchBonus: number;
  game?: GameId;
  player?: string;
  events: QuestEvent[];
}

export function settleBet(run: RunState, tx: string, returnedRaw: number, fx: Effects): SettleOutcome {
  const round = run.open[tx];
  const empty: SettleOutcome = { run, ok: false, wager: 0, returned: 0, cashback: 0, streakBonus: 0, glitchBonus: 0, events: [] };
  if (!round) return empty;
  const { [tx]: _, ...rest } = run.open;
  const closed = [...run.closed.slice(-199), tx];
  if (run.status !== 'running') return { ...empty, run: { ...run, open: rest, closed } }; // level already over → voided

  const cap = Math.floor(round.wager * GAME_BY_ID[round.game].maxMultiplier);
  const returned = Math.max(0, Math.min(cap, Math.floor(Number.isFinite(returnedRaw) ? returnedRaw : 0)));
  const g = round.glitch;
  const bonus = !g || (g.kind === 'refund' && run.refundedGlitch === g.id) ? 0 : glitchBonus(g, round.game, round.wager, returned, run.baseStartCapital);
  const refunded = g?.kind === 'refund' && bonus > 0;
  const cashback = returned < round.wager && !refunded ? Math.floor(((round.wager - returned) * fx.cashbackPct) / 100) : 0;

  let winStreak = run.winStreak;
  if (returned > round.wager) winStreak += 1;
  else if (returned < round.wager) winStreak = 0;
  const streakBonus = fx.streakBonusPct > 0 && returned > round.wager && winStreak > 0 && winStreak % 3 === 0
    ? Math.floor((run.baseStartCapital * fx.streakBonusPct) / 100)
    : 0;

  const balance = run.balance + returned + cashback + streakBonus + bonus;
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
    ...(bonus !== 0 ? { glitchTotal: run.glitchTotal + bonus, lastGlitchBonus: { n: (run.lastGlitchBonus?.n ?? 0) + 1, amount: bonus } } : {}),
    // The refund is a one-off: the event is over once it has been used.
    ...(refunded ? { refundedGlitch: g.id, glitch: run.glitch?.id === g.id ? null : run.glitch } : {}),
  };
  const events: QuestEvent[] = [
    { type: 'round', game: round.game, wager: round.wager, returned },
    { type: 'balance', balance, startCapital: run.startCapital },
  ];
  const ended = checkEnd(next);
  events.push(...ended.events);
  return { run: ended.run, ok: true, wager: round.wager, returned, cashback, streakBonus, glitchBonus: bonus, game: round.game, player: round.player, events };
}

/**
 * Move the real play clock to `playMs`: starts and ends glitch events and lets the level
 * clock follow (it stands still while time is frozen).
 */
export function setPlayTime(run: RunState, playMs: number, highestLevelIndex: number, rng: Rng = cryptoRng): { run: RunState; events: QuestEvent[] } {
  if (run.status !== 'running') return { run, events: [] };
  const games = GAME_META.filter((g) => g.unlockLevel <= highestLevelIndex).map((g) => g.id);
  const clock = advanceClock(run, playMs, games, rng);
  return setElapsed({ ...run, ...clock, elapsedMs: run.elapsedMs }, clock.elapsedMs);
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

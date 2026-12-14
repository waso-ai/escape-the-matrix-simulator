/**
 * Runtime of one level attempt: connects the money rules (run.ts) with the round engine
 * (rounds.ts). Solo store and server both drive exactly this class, so the same code
 * decides every round everywhere.
 *
 *   play()   debits the stake and decides / opens the round
 *   act()    a decision in a multi-step round (hit, reveal, cash out …)
 *   finish() credits the payout once the player has seen the animation
 */
import { GAME_BY_ID, type GameId } from './games.ts';
import type { ActiveGlitch } from './glitch.ts';
import { cryptoRng, type Rng } from './rng.ts';
import {
  abandonRound,
  actRound,
  autoResolve,
  autoResolveAt,
  extraStake,
  parseInput,
  startRound,
  viewRound,
  type RoundAction,
  type RoundState,
  type RoundView,
} from './rounds.ts';
import type { QuestEvent } from './quests.ts';
import { placeBet, raiseBet, setPlayTime, settleBet, type RunState, type SettleOutcome } from './run.ts';
import type { Effects } from './upgrades.ts';

/** Plinko balls may overlap; every other game has one round at a time. */
const maxOpen = (game: GameId) => (game === 'plinko' ? 5 : 1);

export type PlayResult = { ok: true; view: RoundView } | { ok: false; reason: string };

export class RunRuntime {
  run: RunState;
  fx: Effects;
  rounds: Map<string, RoundState>;
  /** RNG per game and round number (seeded in the daily challenge). */
  rngFor: (game: GameId, n: number) => Rng;
  played: Partial<Record<GameId, number>>;
  rngs: Map<string, Rng>;
  /** Decides when and which glitch events happen (seeded in the daily challenge). */
  glitchRng: Rng;
  /** Games up to this level can be played (and picked by glitch events). */
  highestLevelIndex: number;

  constructor(run: RunState, fx: Effects, highestLevelIndex: number, rngFor: (game: GameId, n: number) => Rng = () => cryptoRng, glitchRng: Rng = cryptoRng) {
    this.highestLevelIndex = highestLevelIndex;
    this.glitchRng = glitchRng;
    this.run = run;
    this.fx = fx;
    this.rngFor = rngFor;
    this.rounds = new Map();
    this.played = {};
    this.rngs = new Map();
  }

  /** Set the play clock (real ms since the level started). Time-out fails the level and voids all open rounds. */
  setPlayTime(ms: number): { events: QuestEvent[]; glitch: ActiveGlitch | null } {
    const before = this.run.glitchCount;
    const { run, events } = setPlayTime(this.run, ms, this.highestLevelIndex, this.glitchRng);
    this.run = run;
    if (run.status !== 'running') this.clear();
    return { events, glitch: run.status === 'running' && run.glitchCount !== before ? run.glitch : null };
  }

  play(tx: string, player: string, wager: number, rawInput: unknown, now: number): PlayResult {
    const existing = this.rounds.get(tx);
    if (existing && this.run.open[tx]?.player === player) return { ok: true, view: viewRound(tx, existing) }; // retried message
    const input = parseInput(rawInput, wager);
    if (typeof input === 'string') return { ok: false, reason: input };
    if (GAME_BY_ID[input.game].unlockLevel > this.highestLevelIndex) return { ok: false, reason: 'Spiel gesperrt' };
    if (this.roundsOf(player, input.game).length >= maxOpen(input.game)) return { ok: false, reason: 'Es läuft schon eine Runde' };
    const bet = placeBet(this.run, tx, wager, input.game, player);
    if (!bet.ok) return bet;
    this.run = bet.run;
    const n = this.played[input.game] ?? 0;
    this.played[input.game] = n + 1;
    const rng = this.rngFor(input.game, n);
    this.rngs.set(tx, rng);
    const state = startRound(input, wager, rng, now);
    this.rounds.set(tx, state);
    return { ok: true, view: viewRound(tx, state) };
  }

  act(tx: string, player: string, action: RoundAction, now: number): PlayResult {
    const state = this.rounds.get(tx);
    if (!state || this.run.open[tx]?.player !== player || this.run.status !== 'running') return { ok: false, reason: 'Runde nicht aktiv' };
    if (state.done) return { ok: true, view: viewRound(tx, state) }; // the answer got lost on the way
    const extra = extraStake(state, action);
    const before = this.run;
    if (extra > 0) {
      const raised = raiseBet(this.run, tx, extra);
      if (!raised.ok) return raised;
      this.run = raised.run;
    }
    const res = actRound(state, action, this.rngs.get(tx) ?? cryptoRng, now);
    if (!res.ok) {
      this.run = before;
      return res;
    }
    this.rounds.set(tx, res.state);
    return { ok: true, view: viewRound(tx, res.state) };
  }

  /** Credit a decided round. Undecided rounds can't be finished. */
  finish(tx: string, player: string): SettleOutcome | null {
    const state = this.rounds.get(tx);
    if (!state?.done || this.run.open[tx]?.player !== player) return null;
    const out = settleBet(this.run, tx, state.returned, this.fx);
    this.run = out.run;
    this.drop(tx);
    if (this.run.status !== 'running') this.clear();
    return out;
  }

  /** Resolve a Crash round whose time has come. Returns its view when it is over. */
  resolveDue(tx: string, now: number, graceMs = 0): RoundView | null {
    const state = this.rounds.get(tx);
    if (!state) return null;
    const at = autoResolveAt(state, graceMs);
    if (at === null || now < at - 2) return null;
    const next = autoResolve(state);
    this.rounds.set(tx, next);
    return viewRound(tx, next);
  }

  dueAt(tx: string, graceMs = 0): number | null {
    const state = this.rounds.get(tx);
    return state ? autoResolveAt(state, graceMs) : null;
  }

  roundsOf(player: string, game?: GameId): string[] {
    return Object.entries(this.run.open)
      .filter(([, o]) => o.player === player && (!game || o.game === game))
      .map(([tx]) => tx);
  }

  /** The player walked away (or lost the page): wrap up open rounds the fair way and credit them. */
  closeOpen(player: string, now: number, game?: GameId): SettleOutcome[] {
    const outcomes: SettleOutcome[] = [];
    for (const tx of this.roundsOf(player, game)) {
      const state = this.rounds.get(tx);
      if (!state) continue;
      if (!state.done) this.rounds.set(tx, abandonRound(state, this.rngs.get(tx) ?? cryptoRng, now));
      const out = this.finish(tx, player);
      if (out?.ok) outcomes.push(out);
    }
    return outcomes;
  }

  /** Same, but only when a new round would not fit beside the old one. */
  closeBlocking(player: string, game: unknown, now: number): SettleOutcome[] {
    if (typeof game !== 'string' || game === 'plinko') return [];
    return this.closeOpen(player, now, game as GameId);
  }
  drop(tx: string) {
    this.rounds.delete(tx);
    this.rngs.delete(tx);
  }

  clear() {
    this.rounds.clear();
    this.rngs.clear();
  }
}

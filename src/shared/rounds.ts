/**
 * Round engine: the outcome of every game round is decided here — in the browser for solo,
 * on the server for co-op and the daily challenge. Clients only send their stake and
 * decisions; they get a RoundView that never contains hidden information
 * (dealer hole card, mine positions, crash point) before the round is over.
 */
import {
  compareHands,
  createShoe,
  dealerShouldHit,
  handValue,
  isBlackjack,
  payoutFor,
  type Card,
  type Outcome,
} from './logic/blackjack.ts';
import { coinflipPayout, flipCoin, type Side } from './logic/coinflip.ts';
import { CRASH_GROWTH, CRASH_MAX, crashPayout, drawCrashPoint, multiplierAt, timeToReach } from './logic/crash.ts';
import { MAX_CHANCE, MIN_CHANCE, dicePayout, isWin, rollDice, winChance, type DiceMode } from './logic/dice.ts';
import { HILO_MAX, drawHiloCard, hiloPayout, isCorrect, stepMultiplier, winProbability, type HiloCard } from './logic/hilo.ts';
import { MINES_TILES, minesMultiplier, placeMines } from './logic/mines.ts';
import { dropBall, plinkoPayout } from './logic/plinko.ts';
import { describeBet, settleRoulette, spinRoulette, totalStake, type BetMap } from './logic/roulette.ts';
import { PAYLINES, evaluateGrid, gridFromStops, spinStops } from './logic/slots.ts';
import { WHEEL_VALUES, spinWheel, wheelPayout, type WheelBets } from './logic/wheel.ts';
import { GAME_BY_ID, isGameId, type GameId } from './games.ts';
import type { Rng } from './rng.ts';

// ---------------------------------------------------------------- what the client sends
export type RoundInput =
  | { game: 'coinflip'; pick: Side }
  | { game: 'slots' }
  | { game: 'roulette'; bets: BetMap }
  | { game: 'wheel'; bets: WheelBets }
  | { game: 'dice'; mode: DiceMode; target: number }
  | { game: 'plinko' }
  | { game: 'blackjack' }
  | { game: 'hilo' }
  | { game: 'mines'; count: number }
  | { game: 'crash'; auto: number | null; fast: boolean };

export type RoundAction =
  | { a: 'hit' }
  | { a: 'stand' }
  | { a: 'double' }
  | { a: 'higher' }
  | { a: 'lower' }
  | { a: 'reveal'; tile: number }
  /** `at` is only used by Crash: the multiplier the player saw when cashing out. */
  | { a: 'cashout'; at?: number };

// ---------------------------------------------------------------- what the client sees
export type RoundData =
  | { game: 'coinflip'; result: Side }
  | { game: 'slots'; stops: number[] }
  | { game: 'roulette'; number: number }
  | { game: 'wheel'; segment: number }
  | { game: 'dice'; roll: number; win: boolean }
  | { game: 'plinko'; path: (0 | 1)[]; bucket: number }
  /** `dealer` holds only the visible cards; `hole` says whether one lies face down. */
  | { game: 'blackjack'; player: Card[]; dealer: Card[]; hole: boolean; outcome: Outcome | null }
  | { game: 'hilo'; card: HiloCard; mult: number; steps: number; end: 'cashout' | 'wrong' | 'tie' | 'max' | null }
  | { game: 'mines'; count: number; revealed: number[]; hit: number | null; mines: number[] | null }
  | { game: 'crash'; growth: number; crashPoint: number | null; cashedAt: number | null };

export interface RoundView {
  tx: string;
  game: GameId;
  wager: number;
  done: boolean;
  /** Total coins coming back (stake included); 0 while the round is still open. */
  returned: number;
  data: RoundData;
}

// ---------------------------------------------------------------- server-side state
export interface RoundState {
  game: GameId;
  wager: number;
  startedAt: number;
  done: boolean;
  returned: number;
  data: RoundData;
  /** Hidden until the round is over. */
  secret: { deck?: Card[]; hole?: Card; mines?: number[]; crashPoint?: number; auto?: number | null };
}

/** Messages arrive late: a crash is announced this long after it happened (co-op). */
export const CRASH_GRACE_MS = 400;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const posInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;

/** Validate an untrusted round request. Returns a clean input or an error text. */
export function parseInput(raw: unknown, wager: number): RoundInput | string {
  if (!isObj(raw) || !isGameId(raw.game)) return 'Unbekanntes Spiel';
  if (!posInt(wager)) return 'Ungültiger Einsatz';
  switch (raw.game) {
    case 'coinflip':
      return raw.pick === 'heads' || raw.pick === 'tails' ? { game: 'coinflip', pick: raw.pick } : 'Ungültige Seite';
    case 'slots':
      return wager % PAYLINES.length === 0 ? { game: 'slots' } : 'Einsatz nur in 5er-Schritten';
    case 'roulette': {
      if (!isObj(raw.bets)) return 'Keine Einsätze';
      const bets: BetMap = {};
      for (const [key, amount] of Object.entries(raw.bets)) {
        if (!validRouletteKey(key) || !posInt(amount)) return 'Ungültige Wette';
        bets[key] = amount;
      }
      return totalStake(bets) === wager ? { game: 'roulette', bets } : 'Einsatz passt nicht zu den Wetten';
    }
    case 'wheel': {
      if (!isObj(raw.bets)) return 'Keine Einsätze';
      const bets: WheelBets = {};
      let sum = 0;
      for (const [key, amount] of Object.entries(raw.bets)) {
        const v = WHEEL_VALUES.find((x) => String(x) === key);
        if (v === undefined || typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 0) return 'Ungültige Wette';
        bets[v] = amount;
        sum += amount;
      }
      return sum === wager ? { game: 'wheel', bets } : 'Einsatz passt nicht zu den Wetten';
    }
    case 'dice': {
      const { mode, target } = raw;
      if ((mode !== 'under' && mode !== 'over') || !posInt(target)) return 'Ungültiges Ziel';
      const c = winChance(mode, target);
      return c >= MIN_CHANCE && c <= MAX_CHANCE ? { game: 'dice', mode, target } : 'Ungültiges Ziel';
    }
    case 'mines':
      return posInt(raw.count) && raw.count < MINES_TILES ? { game: 'mines', count: raw.count } : 'Ungültige Minenzahl';
    case 'crash': {
      const auto = typeof raw.auto === 'number' && raw.auto >= 1.01 ? Math.floor(Math.min(raw.auto, CRASH_MAX) * 100 + 1e-6) / 100 : null;
      return { game: 'crash', auto, fast: raw.fast === true };
    }
    default:
      return { game: raw.game } as RoundInput;
  }
}

function validRouletteKey(key: string): boolean {
  const m = /^(n|dozen|col):(\d{1,2})$/.exec(key);
  if (m) {
    const v = Number(m[2]);
    return m[2] === String(v) && (m[1] === 'n' ? v <= 36 : v >= 1 && v <= 3);
  }
  return ['red', 'black', 'odd', 'even', 'low', 'high'].includes(key) && !!describeBet(key);
}

// ---------------------------------------------------------------- starting a round
export function startRound(input: RoundInput, wager: number, rng: Rng, now: number): RoundState {
  const base = { game: input.game, wager, startedAt: now, secret: {} };
  const decided = (data: RoundData, returned: number): RoundState => ({ ...base, data, done: true, returned });
  const open = (data: RoundData, secret: RoundState['secret'] = {}): RoundState => ({ ...base, data, secret, done: false, returned: 0 });

  switch (input.game) {
    case 'coinflip': {
      const result = flipCoin(rng);
      return decided({ game: 'coinflip', result }, coinflipPayout(wager, input.pick, result));
    }
    case 'slots': {
      const stops = spinStops(rng);
      return decided({ game: 'slots', stops }, evaluateGrid(gridFromStops(stops), wager).returned);
    }
    case 'roulette': {
      const number = spinRoulette(rng);
      return decided({ game: 'roulette', number }, settleRoulette(input.bets, number).returned);
    }
    case 'wheel': {
      const segment = spinWheel(rng);
      return decided({ game: 'wheel', segment }, wheelPayout(input.bets, segment));
    }
    case 'dice': {
      const roll = rollDice(rng);
      const win = isWin(input.mode, input.target, roll);
      return decided({ game: 'dice', roll, win }, win ? dicePayout(wager, winChance(input.mode, input.target)) : 0);
    }
    case 'plinko': {
      const { path, bucket } = dropBall(rng);
      return decided({ game: 'plinko', path, bucket }, plinkoPayout(wager, bucket));
    }
    case 'blackjack': {
      const deck = createShoe(undefined, rng).slice(0, 40); // one hand never needs more
      const player = [deck.pop()!];
      const up = deck.pop()!;
      player.push(deck.pop()!);
      const hole = deck.pop()!;
      const s = open({ game: 'blackjack', player, dealer: [up], hole: true, outcome: null }, { deck, hole });
      const p = isBlackjack(player);
      const d = isBlackjack([up, hole]);
      return p || d ? endBlackjack(s, p && d ? 'push' : p ? 'blackjack' : 'dealerBlackjack', [up, hole]) : s;
    }
    case 'hilo':
      return open({ game: 'hilo', card: drawHiloCard(rng), mult: 1, steps: 0, end: null });
    case 'mines':
      return open({ game: 'mines', count: input.count, revealed: [], hit: null, mines: null }, { mines: [...placeMines(input.count, rng)] });
    case 'crash':
      return open(
        { game: 'crash', growth: CRASH_GROWTH * (input.fast ? 1 / 0.45 : 1), crashPoint: null, cashedAt: null },
        { crashPoint: drawCrashPoint(rng), auto: input.auto },
      );
  }
}

function endBlackjack(s: RoundState, outcome: Outcome, dealer: Card[]): RoundState {
  const d = s.data as Extract<RoundData, { game: 'blackjack' }>;
  return { ...s, done: true, returned: payoutFor(outcome, s.wager), data: { ...d, dealer, hole: false, outcome }, secret: {} };
}

// ---------------------------------------------------------------- decisions during a round
export type ActResult = { ok: true; state: RoundState } | { ok: false; reason: string };
const no = (reason: string): ActResult => ({ ok: false, reason });

/** Extra stake an action needs (double down), so the caller can debit it first. */
export function extraStake(s: RoundState, action: RoundAction): number {
  return s.game === 'blackjack' && action.a === 'double' ? s.wager : 0;
}

export function actRound(s: RoundState, action: RoundAction, rng: Rng, now: number): ActResult {
  if (s.done) return no('Die Runde ist schon vorbei');
  const yes = (state: RoundState): ActResult => ({ ok: true, state });

  switch (s.data.game) {
    case 'blackjack': {
      const d = s.data;
      const { deck, hole } = s.secret as { deck: Card[]; hole: Card };
      const rest = [...deck];
      const dealerTurn = (st: RoundState, player: Card[]): RoundState => {
        const dealer = [d.dealer[0], hole];
        while (dealerShouldHit(dealer)) dealer.push(rest.pop()!);
        return endBlackjack(st, compareHands(player, dealer), dealer);
      };
      if (action.a === 'stand') return yes(dealerTurn(s, d.player));
      if (action.a !== 'hit' && action.a !== 'double') return no('Ungültiger Zug');
      if (action.a === 'double' && d.player.length !== 2) return no('Verdoppeln geht nur mit zwei Karten');
      const player = [...d.player, rest.pop()!];
      const st: RoundState = {
        ...s,
        wager: action.a === 'double' ? s.wager * 2 : s.wager,
        data: { ...d, player },
        secret: { deck: rest, hole },
      };
      const total = handValue(player).total;
      if (total > 21) return yes(endBlackjack(st, 'bust', [d.dealer[0], hole]));
      return yes(action.a === 'double' || total === 21 ? dealerTurn(st, player) : st);
    }
    case 'hilo': {
      const d = s.data;
      const end = (how: 'cashout' | 'wrong' | 'tie' | 'max', returned: number, next: Partial<typeof d> = {}) =>
        yes({ ...s, done: true, returned, data: { ...d, ...next, end: how } });
      if (action.a === 'cashout') return d.steps > 0 ? end('cashout', hiloPayout(s.wager, d.mult)) : no('Erst einmal richtig raten');
      if (action.a !== 'higher' && action.a !== 'lower') return no('Ungültiger Zug');
      if (winProbability(d.card.rank, action.a) === 0) return no('Das ist unmöglich');
      const card = drawHiloCard(rng);
      if (!isCorrect(d.card.rank, card.rank, action.a)) return end(card.rank === d.card.rank ? 'tie' : 'wrong', 0, { card });
      const mult = d.mult * stepMultiplier(d.card.rank, action.a);
      const next = { card, mult, steps: d.steps + 1 };
      return mult >= HILO_MAX ? end('max', hiloPayout(s.wager, mult), next) : yes({ ...s, data: { ...d, ...next } });
    }
    case 'mines': {
      const d = s.data;
      const mines = s.secret.mines!;
      const cap = GAME_BY_ID.mines.maxMultiplier;
      const pay = (safe: number) => Math.floor(s.wager * Math.min(cap, minesMultiplier(d.count, safe)));
      const end = (returned: number, next: Partial<typeof d>) => yes({ ...s, done: true, returned, secret: {}, data: { ...d, ...next, mines } });
      if (action.a === 'cashout') return d.revealed.length > 0 ? end(pay(d.revealed.length), {}) : no('Erst ein Feld aufdecken');
      if (action.a !== 'reveal' || !Number.isInteger(action.tile) || action.tile < 0 || action.tile >= MINES_TILES) return no('Ungültiges Feld');
      if (d.revealed.includes(action.tile)) return no('Schon aufgedeckt');
      if (mines.includes(action.tile)) return end(0, { hit: action.tile });
      const revealed = [...d.revealed, action.tile];
      const full = revealed.length === MINES_TILES - d.count || minesMultiplier(d.count, revealed.length) >= cap;
      return full ? end(pay(revealed.length), { revealed }) : yes({ ...s, data: { ...d, revealed } });
    }
    case 'crash': {
      if (action.a !== 'cashout') return no('Ungültiger Zug');
      const d = s.data;
      const nowMult = multiplierAt((now - s.startedAt) / 1000, d.growth);
      // Nobody can cash out at a multiplier that hasn't been reached yet; a lower claim only costs the player.
      const claimed = typeof action.at === 'number' && Number.isFinite(action.at) ? Math.floor(action.at * 100 + 1e-6) / 100 : nowMult;
      const at = Math.max(1, Math.min(claimed, nowMult));
      return yes(at < s.secret.crashPoint! ? endCrash(s, at) : endCrash(s, null));
    }
    default:
      return no('Ungültiger Zug');
  }
}

function endCrash(s: RoundState, cashedAt: number | null): RoundState {
  const d = s.data as Extract<RoundData, { game: 'crash' }>;
  return {
    ...s,
    done: true,
    returned: cashedAt === null ? 0 : crashPayout(s.wager, cashedAt),
    data: { ...d, crashPoint: s.secret.crashPoint!, cashedAt },
    secret: {},
  };
}

/** When a round resolves on its own (Crash: auto cash-out or the crash). Null = waits for the player. */
export function autoResolveAt(s: RoundState, graceMs = 0): number | null {
  if (s.done || s.data.game !== 'crash') return null;
  const { crashPoint, auto } = s.secret as { crashPoint: number; auto: number | null };
  const auto1 = auto !== null && auto <= crashPoint;
  return s.startedAt + timeToReach(auto1 ? auto : crashPoint, s.data.growth) * 1000 + (auto1 ? 0 : graceMs);
}

export function autoResolve(s: RoundState): RoundState {
  if (s.done || s.data.game !== 'crash') return s;
  const { crashPoint, auto } = s.secret as { crashPoint: number; auto: number | null };
  return endCrash(s, auto !== null && auto <= crashPoint ? auto : null);
}

/** The player left in the middle of a round: stand, or take what has been won so far. */
export function abandonRound(s: RoundState, rng: Rng, now: number): RoundState {
  if (s.done) return s;
  const d = s.data;
  const act = (action: RoundAction): RoundState => {
    const res = actRound(s, action, rng, now);
    return res.ok ? res.state : { ...s, done: true, returned: 0, secret: {} };
  };
  if (d.game === 'blackjack') return act({ a: 'stand' });
  if (d.game === 'mines' && d.revealed.length === 0) return { ...s, done: true, returned: s.wager, secret: {} }; // nothing revealed yet
  return act({ a: 'cashout' });
}

/** The public part of a round. */
export function viewRound(tx: string, s: RoundState): RoundView {
  return { tx, game: s.game, wager: s.wager, done: s.done, returned: s.returned, data: s.data };
}

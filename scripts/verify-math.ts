/**
 * Exact math checks for all games. Run with: node scripts/verify-math.ts
 */
import { SYMBOLS, PAYLINES, REEL_STRIPS, evaluateLine, type SymbolId } from '../src/shared/logic/slots.ts';
import { describeBet } from '../src/shared/logic/roulette.ts';
import { PLINKO_MULTIPLIERS, PLINKO_ROWS } from '../src/shared/logic/plinko.ts';
import { minesMultiplier, MINES_TILES } from '../src/shared/logic/mines.ts';
import { stepMultiplier, winProbability } from '../src/shared/logic/hilo.ts';
import { COINFLIP_MULTIPLIER } from '../src/shared/logic/coinflip.ts';
import { WHEEL_SEGMENTS, WHEEL_VALUES, wheelPayout } from '../src/shared/logic/wheel.ts';
import { drawCrashPoint } from '../src/shared/logic/crash.ts';
import { handValue } from '../src/shared/logic/blackjack.ts';
import { GAME_META, type GameId } from '../src/shared/games.ts';
import { STORY_LEVELS } from '../src/shared/levels.ts';
import { seededRng } from '../src/shared/rng.ts';
import type { RoundAction, RoundInput } from '../src/shared/rounds.ts';
import { createRun, startRun, type RunState } from '../src/shared/run.ts';
import { RunRuntime } from '../src/shared/runtime.ts';
import { computeEffects } from '../src/shared/upgrades.ts';

// Glücksrad: exact, every field
{
  const rows = WHEEL_VALUES.map((v) => {
    let ret = 0;
    for (let s = 0; s < WHEEL_SEGMENTS.length; s++) ret += wheelPayout({ [v]: 1 }, s);
    return `${v}:1 → ${((ret / WHEEL_SEGMENTS.length) * 100).toFixed(3)}%`;
  });
  console.log(`Glücksrad  ${WHEEL_SEGMENTS.length} Felder · ${rows.join(' · ')}`);
}

// Crash: Monte Carlo of the real crash-point generator for several cash-out targets
{
  const N = 2_000_000;
  const targets = [1.5, 2, 5, 20];
  const wins = targets.map(() => 0);
  for (let i = 0; i < N; i++) {
    const c = drawCrashPoint();
    targets.forEach((t, k) => {
      if (c >= t) wins[k]++;
    });
  }
  console.log(`Crash      ${targets.map((t, k) => `×${t} → ${((wins[k] / N) * t * 100).toFixed(2)}%`).join(' · ')} (Simulation, Soll 97 %)`);
}

const pct = (x: number) => `${(x * 100).toFixed(3)}%`;

// Slots: exact RTP from the real reel strips. Every stop is equally likely, so on any
// payline reel r shows each symbol with probability (copies on strip r) / 38. Enumerate 7^5.
{
  const n = SYMBOLS.length;
  const freq = REEL_STRIPS.map((strip) => SYMBOLS.map((s) => strip.filter((x) => x === s.id).length / strip.length));
  let ev = 0;
  for (let c = 0; c < n ** 5; c++) {
    let k = c;
    let p = 1;
    const line: SymbolId[] = [];
    for (let r = 0; r < 5; r++) {
      const i = k % n;
      k = Math.floor(k / n);
      p *= freq[r][i];
      line.push(SYMBOLS[i].id);
    }
    const res = evaluateLine(line);
    if (res) ev += p * res.multiplier;
  }
  console.log(`Slots      RTP ${pct(ev)} (${PAYLINES.length} Linien, echte Walzenbänder à ${REEL_STRIPS[0].length} Symbole)`);
}

// Roulette: every bet type
{
  const rtps = ['n:7', 'red', 'odd', 'low', 'dozen:2', 'col:3'].map((key) => {
    const spec = describeBet(key);
    let covered = 0;
    for (let x = 0; x <= 36; x++) if (spec.covers(x)) covered++;
    return (covered * (spec.odds + 1)) / 37;
  });
  console.log(`Roulette   RTP ${rtps.map(pct).join(' / ')}`);
}

// Coinflip
console.log(`Coinflip   RTP ${pct(0.5 * COINFLIP_MULTIPLIER)}`);

// Plinko: binomial
{
  let ev = 0;
  let c = 1;
  for (let k = 0; k <= PLINKO_ROWS; k++) {
    ev += (c / 2 ** PLINKO_ROWS) * PLINKO_MULTIPLIERS[k];
    c = (c * (PLINKO_ROWS - k)) / (k + 1);
  }
  console.log(`Plinko     RTP ${pct(ev)}`);
}

// Mines: EV of cashing out after k diamonds = P(survive k) * multiplier(k)
{
  const rows: string[] = [];
  for (const m of [1, 3, 10, 24]) {
    const k = Math.min(3, MINES_TILES - m);
    let p = 1;
    for (let i = 0; i < k; i++) p *= (MINES_TILES - m - i) / (MINES_TILES - i);
    rows.push(`${m} Minen/${k} Felder ${pct(p * minesMultiplier(m, k))}`);
  }
  console.log(`Mines      ${rows.join(' · ')}`);
}

// Higher/Lower: one step EV for every card
{
  let worst = 1;
  for (let r = 1; r <= 13; r++)
    for (const g of ['higher', 'lower'] as const) {
      const p = winProbability(r, g);
      if (p > 0) worst = Math.min(worst, p * stepMultiplier(r, g));
    }
  console.log(`HiLo       RTP pro Zug ${pct(worst)}`);
}

// Dice (50 %) and Blackjack are listed here for completeness; Blackjack depends on the player.
const BASE_RTP: Record<GameId, number> = {
  coinflip: 0.98, slots: 0.957, roulette: 0.973, wheel: 0.96, blackjack: 0.995, hilo: 0.97, dice: 0.99, crash: 0.97, plinko: 0.975, mines: 0.97,
};

// Glitch events: long runs of the real engine with a constant stake, one round every 6 seconds.
// Measured is only what the events add, which is then put on top of the exact RTP.
{
  const ROUNDS = 150_000;
  const WAGER = 1_000;
  const inputs: Record<GameId, RoundInput> = {
    coinflip: { game: 'coinflip', pick: 'heads' },
    slots: { game: 'slots' },
    roulette: { game: 'roulette', bets: { red: WAGER } },
    wheel: { game: 'wheel', bets: { 3: WAGER } },
    blackjack: { game: 'blackjack' },
    hilo: { game: 'hilo' },
    dice: { game: 'dice', mode: 'under', target: 50 },
    crash: { game: 'crash', auto: 2, fast: false },
    plinko: { game: 'plinko' },
    mines: { game: 'mines', count: 3 },
  };
  /** Plays one round with a simple strategy and returns the glitch bonus. */
  const round = (rt: RunRuntime, tx: string, game: GameId, now: number): number => {
    const res = rt.play(tx, 'p', WAGER, inputs[game], now);
    if (!res.ok) throw new Error(res.reason);
    let view = res.view;
    for (let step = 0; !view.done; step++) {
      const d = view.data;
      let action: RoundAction = { a: 'cashout' };
      if (d.game === 'crash') {
        view = rt.resolveDue(tx, Infinity)!;
        continue;
      }
      if (d.game === 'blackjack') action = { a: handValue(d.player).total < 17 ? 'hit' : 'stand' };
      if (d.game === 'hilo' && step === 0) action = { a: d.card.rank <= 7 ? 'higher' : 'lower' };
      if (d.game === 'mines' && step < 2) action = { a: 'reveal', tile: step };
      const next = rt.act(tx, 'p', action, now);
      if (!next.ok) throw new Error(next.reason);
      view = next.view;
    }
    return rt.finish(tx, 'p')!.glitchBonus;
  };
  /** Share of the stake the events add. `chase`: the player always walks to the table that pays better. */
  const extra = (game: GameId, chase: boolean): number => {
    const rng = seededRng(`glitch-${game}`);
    const base = startRun(createRun(STORY_LEVELS - 1, computeEffects({}), () => 0), rng);
    const run: RunState = { ...base, balance: 1e12, target: 1e15, timeLimitMs: 1e15 };
    const rt = new RunRuntime(run, computeEffects({}), STORY_LEVELS - 1, () => rng, rng);
    let sum = 0;
    for (let i = 0; i < ROUNDS; i++) {
      const now = i * 6_000;
      rt.setPlayTime(now);
      const g = rt.run.glitch;
      const table = chase && g?.kind === 'table' && now >= g.startsAt ? g.game! : game;
      sum += round(rt, `t${i}`, table, now);
    }
    return sum / (ROUNDS * WAGER);
  };
  const games = GAME_META.map((g) => g.id);
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const stay = games.map((g) => BASE_RTP[g] + extra(g, false));
  const chase = games.map((g) => BASE_RTP[g] + extra(g, true));
  console.log('\nMit Glitch-Ereignissen (gleichbleibender Einsatz, eine Runde alle 6 s):');
  games.forEach((g, i) => console.log(`  ${g.padEnd(10)} ohne ${pct(BASE_RTP[g])} · am Tisch geblieben ${pct(stay[i])} · jeden Bonustisch genutzt ${pct(chase[i])}`));
  console.log(`  Durchschnitt: ohne ${pct(avg(games.map((g) => BASE_RTP[g])))} · mit ${pct(avg(stay))} · Bonustische ${pct(avg(chase))}`);
  if (Math.max(avg(stay), avg(chase)) > 1) {
    console.error('FEHLER: Glitch-Ereignisse heben den durchschnittlichen RTP über 100 % – Gewichte in src/shared/glitch.ts anpassen.');
    process.exit(1);
  }
}

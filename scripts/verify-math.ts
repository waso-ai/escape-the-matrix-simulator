/**
 * Exact math checks for all games. Run with: node scripts/verify-math.ts
 */
import { SYMBOLS, PAYLINES, REEL_STRIPS, evaluateLine, type SymbolId } from '../src/games/slots/slotsLogic.ts';
import { describeBet } from '../src/games/roulette/rouletteLogic.ts';
import { PLINKO_MULTIPLIERS, PLINKO_ROWS } from '../src/games/plinko/plinkoLogic.ts';
import { minesMultiplier, MINES_TILES } from '../src/games/mines/minesLogic.ts';
import { stepMultiplier, winProbability } from '../src/games/hilo/hiloLogic.ts';
import { COINFLIP_MULTIPLIER } from '../src/games/coinflip/coinflipLogic.ts';
import { WHEEL_SEGMENTS, WHEEL_VALUES, wheelPayout } from '../src/games/wheel/wheelLogic.ts';
import { drawCrashPoint } from '../src/games/crash/crashLogic.ts';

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

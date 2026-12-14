import { cryptoRng, weightedIndex, type Rng } from '../rng.ts';

export type SymbolId = 'cherry' | 'lemon' | 'bell' | 'clover' | 'gem' | 'seven' | 'crown';

export interface SlotSymbol {
  id: SymbolId;
  name: string;
  /** Relative frequency on every reel position. */
  weight: number;
  /** Line-bet multipliers for 2, 3, 4, 5 in a row from the left (0 = no win). */
  pays: [number, number, number, number];
}

/** Crown is wild: it substitutes for every symbol and pays the top prize on its own. */
export const WILD: SymbolId = 'crown';

export const SYMBOLS: SlotSymbol[] = [
  { id: 'cherry', name: 'Kirsche', weight: 10, pays: [2, 4, 12, 30] },
  { id: 'lemon', name: 'Zitrone', weight: 9, pays: [0, 7, 18, 45] },
  { id: 'bell', name: 'Glocke', weight: 7, pays: [0, 13, 30, 90] },
  { id: 'clover', name: 'Kleeblatt', weight: 5, pays: [0, 18, 60, 180] },
  { id: 'gem', name: 'Diamant', weight: 4, pays: [0, 30, 120, 400] },
  { id: 'seven', name: 'Sieben', weight: 2, pays: [0, 60, 300, 1000] },
  { id: 'crown', name: 'Krone (Wild)', weight: 1, pays: [0, 100, 500, 2500] },
];

export const SYMBOL_BY_ID = Object.fromEntries(SYMBOLS.map((s) => [s.id, s])) as Record<SymbolId, SlotSymbol>;
const WEIGHTS = SYMBOLS.map((s) => s.weight);

export const REELS = 5;
export const ROWS = 3;

/** Paylines as row index per reel (0 = top, 1 = middle, 2 = bottom). */
export const PAYLINES: number[][] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
];

/** grid[reel][row] */
export type Grid = SymbolId[][];

/** Random symbol by weight — only used for decoration (e.g. idle 3D machines). */
export function randomSymbol(): SymbolId {
  return SYMBOLS[weightedIndex(WEIGHTS)].id;
}

// ---------------------------------------------------------------- reel strips
/**
 * Like a real machine, every reel is a fixed circular strip. Each strip holds every
 * symbol exactly `weight` times (38 stops), in its own order and never with two equal
 * symbols next to each other. A spin only picks one stop per reel; the visible column
 * is the stop plus its two neighbours. Because each strip has the same symbol counts as
 * the weights, the odds (and the RTP) match the paytable math exactly.
 */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seeded shuffle of all symbol copies. */
function buildStrip(seed: number): SymbolId[] {
  const rand = seeded(seed);
  const strip = SYMBOLS.flatMap((s) => Array.from({ length: s.weight }, () => s.id));
  for (let i = strip.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [strip[i], strip[j]] = [strip[j], strip[i]];
  }
  return strip;
}

/**
 * A strip is accepted when equal symbols are well spread around the ring:
 * never adjacent, and copies of each symbol at least about half their fair spacing apart
 * (so the rare 7s and diamonds don't clump together).
 */
function validStrip(strip: SymbolId[]): boolean {
  const n = strip.length;
  for (const sym of SYMBOLS) {
    const pos = strip.flatMap((s, i) => (s === sym.id ? [i] : []));
    const minGap = Math.max(2, Math.floor(n / sym.weight / 2));
    for (let k = 0; k < pos.length; k++) {
      const gap = (pos[(k + 1) % pos.length] - pos[k] + n) % n || n;
      if (gap < minGap) return false;
    }
  }
  // The two jackpot symbols should not sit right next to each other either.
  return strip.every((s, i) => {
    const t = strip[(i + 1) % n];
    return !((s === 'seven' && t === 'crown') || (s === 'crown' && t === 'seven'));
  });
}

/** Search a valid strip (slow; used to generate the fixed strips below and in tests). */
export function generateStrip(reel: number): SymbolId[] {
  for (let seed = (reel + 1) * 1_000_003; ; seed++) {
    const s = buildStrip(seed);
    if (validStrip(s)) return s;
  }
}
export { validStrip };

const CODE: Record<string, SymbolId> = { K: 'cherry', Z: 'lemon', G: 'bell', L: 'clover', D: 'gem', '7': 'seven', W: 'crown' };

/**
 * The fixed reel strips (output of generateStrip(0..4), stored so the page doesn't have to
 * search them on every load). K Kirsche · Z Zitrone · G Glocke · L Kleeblatt · D Diamant · 7 Sieben · W Krone.
 */
export const REEL_STRIPS: SymbolId[][] = [
  'KZKZLKZ7GZKGZKZGDLWGKG7DKGZLKDZKLDZKLG',
  'LGKLGKZGDL7KZKZDGKZKZKDGZKGLWKZGDZLK7Z',
  'WZKGLK7GKLGDLZKZGDKZKDZKZGZL7GDLKZKGZK',
  'KDGLGKZKZGZG7DKZLKDWZLKGZGLKGKZD7KLZKZ',
  '7KDZGKGZLDKZK7ZDKZLKGZLKZKGWLZDGKGKLZG',
].map((s) => [...s].map((c) => CODE[c]));

export const STRIP_LENGTH = REEL_STRIPS[0].length;

const wrap = (i: number) => ((i % STRIP_LENGTH) + STRIP_LENGTH) % STRIP_LENGTH;

/** Visible symbols (top, middle, bottom) of a reel stopped at `stop`. */
export function reelWindow(reel: number, stop: number): SymbolId[] {
  const s = REEL_STRIPS[reel];
  return [s[wrap(stop - 1)], s[wrap(stop)], s[wrap(stop + 1)]];
}

export function gridFromStops(stops: number[]): Grid {
  return stops.map((stop, r) => reelWindow(r, stop));
}

/** One uniformly random stop per reel. */
export function spinStops(rng: Rng = cryptoRng): number[] {
  return Array.from({ length: REELS }, () => rng.int(STRIP_LENGTH));
}

/** Kept for callers that only need a grid. */
export function spinGrid(): Grid {
  return gridFromStops(spinStops());
}

/**
 * The symbols a reel scrolls through from `from` to `to` (top → bottom of the moving
 * strip), with `loops` extra full turns — the reel animates over its real strip.
 */
export function reelPath(reel: number, from: number, to: number, loops: number): SymbolId[] {
  const s = REEL_STRIPS[reel];
  const steps = wrap(from - to) + loops * STRIP_LENGTH;
  // Reel moves down: symbols above the target come into view last → list starts at the target window.
  return Array.from({ length: steps + ROWS }, (_, i) => s[wrap(to - 1 + i)]);
}

/**
 * Suspense: if the first two reels already line up two valuable symbols (or wilds) on a
 * payline, the remaining reels should spin longer.
 */
export function anticipation(grid: Grid): boolean {
  const valuable = new Set<SymbolId>(['clover', 'gem', 'seven', 'crown']);
  return PAYLINES.some((rows) => {
    const a = grid[0][rows[0]];
    const b = grid[1][rows[1]];
    if (a === WILD && b === WILD) return true;
    const base = a === WILD ? b : a;
    return valuable.has(base) && (a === base || a === WILD) && (b === base || b === WILD);
  });
}

export interface LineWin {
  line: number;
  symbol: SymbolId;
  count: number;
  multiplier: number;
}

/** Evaluate one line (5 symbols left → right). Returns the best paying interpretation. */
export function evaluateLine(symbols: SymbolId[]): { symbol: SymbolId; count: number; multiplier: number } | null {
  // Pure wild run.
  let wildRun = 0;
  while (wildRun < symbols.length && symbols[wildRun] === WILD) wildRun++;
  const wildPay = wildRun >= 2 ? SYMBOL_BY_ID[WILD].pays[wildRun - 2] : 0;

  // Run of the first non-wild symbol, with wilds substituting.
  const base = symbols.find((s) => s !== WILD);
  let symPay = 0;
  let symCount = 0;
  if (base) {
    while (symCount < symbols.length && (symbols[symCount] === base || symbols[symCount] === WILD)) symCount++;
    symPay = symCount >= 2 ? SYMBOL_BY_ID[base].pays[symCount - 2] : 0;
  }

  if (wildPay === 0 && symPay === 0) return null;
  return wildPay >= symPay
    ? { symbol: WILD, count: wildRun, multiplier: wildPay }
    : { symbol: base as SymbolId, count: symCount, multiplier: symPay };
}

export interface SpinOutcome {
  wins: LineWin[];
  /** Sum of line multipliers (each line is staked with bet / lines). */
  totalMultiplier: number;
  returned: number;
}

/** Total stake is split evenly over all paylines. */
export function evaluateGrid(grid: Grid, stake: number): SpinOutcome {
  const wins: LineWin[] = [];
  PAYLINES.forEach((rows, line) => {
    const res = evaluateLine(rows.map((row, reel) => grid[reel][row]));
    if (res) wins.push({ line, ...res });
  });
  const totalMultiplier = wins.reduce((a, w) => a + w.multiplier, 0);
  return { wins, totalMultiplier, returned: Math.floor((stake * totalMultiplier) / PAYLINES.length) };
}

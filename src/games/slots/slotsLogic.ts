import { weightedIndex } from '../../systems/rng.ts';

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

export function randomSymbol(): SymbolId {
  return SYMBOLS[weightedIndex(WEIGHTS)].id;
}

export function spinGrid(): Grid {
  return Array.from({ length: REELS }, () => Array.from({ length: ROWS }, randomSymbol));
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

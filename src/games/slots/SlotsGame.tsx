import { motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionDock } from '../../components/ActionDock';
import { BetSelector, defaultBet } from '../../components/BetSelector';
import { Button } from '../../components/Button';
import { ResultBanner, makeResult, type RoundResult } from '../../components/ResultBanner';
import { useCasino, useSpeed } from '../../hooks/useCasino';
import { useIsPhone } from '../../hooks/useMedia';
import { sfx } from '../../systems/SoundSystem';
import { SlotLever } from './SlotLever';
import { SlotSymbolIcon } from './SlotSymbolIcon';
import {
  PAYLINES,
  REELS,
  ROWS,
  SYMBOLS,
  SYMBOL_BY_ID,
  anticipation,
  evaluateGrid,
  gridFromStops,
  reelPath,
  spinStops,
  type LineWin,
  type SymbolId,
} from '../../shared/logic/slots';

const LINE_COLORS = ['#ffe4a0', '#5ee1ff', '#ff6b8b', '#4fe39a', '#b38cff'];
const LINE_NAMES = ['Mitte', 'Oben', 'Unten', 'V-Form', 'Dach'];

interface ReelState {
  /** Symbols currently in the moving strip (top → bottom); 3 when standing still. */
  path: SymbolId[];
  spinId: number;
  duration: number;
}

const fmt = (v: number) => v.toLocaleString('de-AT', { maximumFractionDigits: 2 });

function linePoints(line: number, count = REELS) {
  return PAYLINES[line]
    .slice(0, count)
    .map((row, reel) => `${reel * 100 + 50},${row * 100 + 50}`)
    .join(' ');
}

/** Tiny 5×3 diagram of one payline. */
function LineDiagram({ line }: { line: number }) {
  return (
    <svg viewBox="0 0 50 30" className="h-6 w-10">
      {Array.from({ length: 15 }).map((_, i) => (
        <rect key={i} x={(i % 5) * 10 + 1.5} y={Math.floor(i / 5) * 10 + 1.5} width="7" height="7" rx="1.5" fill="rgb(255 255 255 / 0.08)" />
      ))}
      <polyline points={PAYLINES[line].map((row, reel) => `${reel * 10 + 5},${row * 10 + 5}`).join(' ')} fill="none" stroke={LINE_COLORS[line]} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export default function SlotsGame() {
  const { session, balance, minBet, running } = useCasino();
  const speed = useSpeed();
  const phone = useIsPhone();
  const CELL = phone ? 70 : 92; // px height of one symbol cell
  // The stake is spread over 5 lines, so it goes in steps of 5 (≥ 1 coin per line):
  // that way every line win is a whole number of coins and nothing gets rounded away.
  const LINES = PAYLINES.length;
  const toLineSteps = useCallback(
    (v: number) => {
      const lineMin = Math.max(1, Math.ceil(minBet / LINES));
      if (balance < lineMin * LINES) return v; // can't afford a full line set → leave as is (spin is disabled)
      return Math.min(Math.floor(balance / LINES), Math.max(lineMin, Math.floor(v / LINES))) * LINES;
    },
    [minBet, balance, LINES],
  );
  const [bet, setBetRaw] = useState(() => toLineSteps(defaultBet(minBet, balance)));
  const setBet = useCallback((v: number) => setBetRaw(toLineSteps(v)), [toLineSteps]);
  const canAfford = bet % LINES === 0 && bet >= Math.max(minBet, LINES) && bet <= balance;
  const busy = useRef(false);
  const [stops, setStops] = useState<number[]>(() => spinStops());
  const [reels, setReels] = useState<ReelState[]>(() => gridFromStops(stops).map((col) => ({ path: col, spinId: 0, duration: 0 })));
  const [spinning, setSpinning] = useState(false);
  const [stoppedReels, setStoppedReels] = useState(REELS);
  const [suspense, setSuspense] = useState(false);
  const [wins, setWins] = useState<LineWin[]>([]);
  const [lastStake, setLastStake] = useState(0);
  const [banner, setBanner] = useState<RoundResult | null>(null);
  const [previewLine, setPreviewLine] = useState<number | null>(null);
  const spinCounter = useRef(0);

  const spin = useCallback(async () => {
    if (spinning || busy.current || !canAfford) return;
    busy.current = true;
    const round = await session.play({ game: 'slots' }, bet);
    busy.current = false;
    if (round?.data.game !== 'slots') return;
    const { tx, wager: stake } = round;
    const next = round.data.stops;
    const nextGrid = gridFromStops(next);
    const tense = anticipation(nextGrid);
    const id = ++spinCounter.current;
    // Each reel stops a bit later than the previous one; with suspense the last three run longer.
    const durations = Array.from({ length: REELS }, (_, r) => (1.0 + r * 0.32 + (tense && r >= 2 ? (r - 1) * 0.55 : 0)) * speed);
    sfx.spin();
    setSpinning(true);
    setSuspense(tense);
    setStoppedReels(0);
    setWins([]);
    setBanner(null);
    setPreviewLine(null);
    // Every reel scrolls over its real strip, from the old stop to the new one (+ full turns).
    setReels(next.map((stop, r) => ({ path: reelPath(r, stops[r], stop, 2 + r + (tense && r >= 2 ? 2 : 0)), spinId: id, duration: durations[r] })));
    durations.forEach((d, r) =>
      window.setTimeout(() => {
        sfx.reelStop();
        setStoppedReels(r + 1);
      }, d * 1000),
    );

    window.setTimeout(() => {
      const outcome = evaluateGrid(nextGrid, stake);
      session.finish(tx);
      setStops(next);
      setReels(nextGrid.map((col) => ({ path: col, spinId: id, duration: 0 })));
      setWins(outcome.wins);
      setLastStake(stake);
      setSpinning(false);
      setSuspense(false);
      const best = [...outcome.wins].sort((a, b) => b.multiplier - a.multiplier)[0];
      const res = makeResult(stake, outcome.returned, {
        detail: best ? `${best.count}× ${SYMBOL_BY_ID[best.symbol].name}${outcome.wins.length > 1 ? ` + ${outcome.wins.length - 1} weitere` : ''}` : undefined,
        title: outcome.returned === 0 ? 'Kein Gewinn' : outcome.returned <= stake ? 'Kleiner Treffer' : undefined,
      });
      // A line hit that pays back less than (or exactly) the stake is shown neutrally.
      if (outcome.returned > 0 && outcome.returned <= stake) res.kind = 'push';
      setBanner(res);
      if (res.kind === 'bigwin') sfx.bigWin();
      else if (outcome.returned > 0) sfx.win();
    }, durations[REELS - 1] * 1000 + 120);
  }, [spinning, session, bet, stops, speed, canAfford]);

  // Space bar spins.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        void spin();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [spin]);

  const winningCells = useMemo(() => {
    const set = new Set<string>();
    for (const w of wins) PAYLINES[w.line].slice(0, w.count).forEach((row, reel) => set.add(`${reel}-${row}`));
    return set;
  }, [wins]);

  /**
   * "Almost" hits: 3+ equal symbols in a row on a payline that don't start on reel 1.
   * They don't pay (wins count from the left) — we explain that instead of leaving it puzzling.
   */
  const nearMiss = useMemo(() => {
    // Only after a real spin result (not on the random start screen).
    if (spinning || !banner || reels.some((r) => r.path.length !== ROWS)) return null;
    const grid = reels.map((r) => r.path);
    for (let l = 0; l < PAYLINES.length; l++) {
      if (wins.some((w) => w.line === l)) continue;
      const syms = PAYLINES[l].map((row, reel) => grid[reel][row]);
      for (let start = 1; start <= REELS - 3; start++) {
        const base: SymbolId = syms.slice(start).find((s) => s !== 'crown') ?? 'crown';
        // The run must really begin here: the symbol to its left has to be something else.
        const left = syms[start - 1];
        if (left === base || left === 'crown') continue;
        let n = 0;
        while (start + n < REELS && (syms[start + n] === base || syms[start + n] === 'crown')) n++;
        if (n >= 3) return { line: l, count: n, symbol: base, start };
      }
    }
    return null;
  }, [spinning, reels, wins, banner]);

  const lineBet = bet / PAYLINES.length;
  const legend: number[][] = [[1, 3], [0], [2, 4]]; // which lines start in which row

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div className="flex flex-col items-center gap-4">
        {/* Cabinet + lever */}
        <div className="flex w-full max-w-[720px] items-start">
          <div className="gold-border relative min-w-0 flex-1 rounded-[28px] p-3 sm:p-5">
            <div className="mb-3 flex items-center justify-between px-1">
              <span className="font-display text-lg font-bold tracking-[0.2em] text-gold-gradient">GOLDEN REELS</span>
              {suspense && spinning ? (
                <motion.span
                  className="text-xs font-extrabold uppercase tracking-[0.25em] text-gold-bright"
                  animate={{ opacity: [0.4, 1, 0.4] }}
                  transition={{ duration: 0.6, repeat: Infinity }}
                >
                  Spannung …
                </motion.span>
              ) : (
                <span className="text-[11px] text-faint">5 Linien · von links</span>
              )}
            </div>
            <div className="flex gap-1.5">
              {/* Payline legend: numbers mark where each line starts — hover to see its path */}
              <div className="flex w-7 shrink-0 flex-col" style={{ height: CELL * ROWS }}>
                {legend.map((lines, row) => (
                  <div key={row} className="flex flex-1 flex-col items-center justify-center gap-1">
                    {lines.map((l) => (
                      <button
                        key={l}
                        onMouseEnter={() => setPreviewLine(l)}
                        onMouseLeave={() => setPreviewLine(null)}
                        onFocus={() => setPreviewLine(l)}
                        onBlur={() => setPreviewLine(null)}
                        className="flex h-5 min-h-0 w-5 items-center justify-center rounded-full font-mono text-[10px] font-extrabold text-ink transition-transform hover:scale-125"
                        style={{ background: LINE_COLORS[l], opacity: wins.length && !wins.some((w) => w.line === l) ? 0.35 : 1 }}
                        aria-label={`Gewinnlinie ${l + 1} (${LINE_NAMES[l]}) anzeigen`}
                      >
                        {l + 1}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
              <div
                className="relative grid min-w-0 flex-1 overflow-hidden rounded-2xl bg-[linear-gradient(180deg,#0a090d,#15121b_50%,#0a090d)] shadow-[inset_0_0_40px_rgb(0_0_0/0.9)]"
                style={{ gridTemplateColumns: `repeat(${REELS}, minmax(0, 1fr))`, height: CELL * ROWS }}
              >
                {reels.map((reel, r) => {
                  const moving = spinning && stoppedReels <= r;
                  const tenseReel = suspense && moving && r >= 2 && stoppedReels >= 2;
                  return (
                    <div key={r} className={`relative overflow-hidden border-r border-white/[0.06] last:border-r-0 ${tenseReel ? 'shadow-[inset_0_0_30px_rgb(233_196_106/0.45)]' : ''}`}>
                      <motion.div
                        key={`${reel.spinId}-${reel.path.length}`}
                        initial={{ y: spinning ? -(reel.path.length - ROWS) * CELL : 0 }}
                        animate={{ y: 0 }}
                        transition={spinning ? { duration: reel.duration, ease: [0.2, 0.05, 0.25, 1.03] } : { duration: 0 }}
                        style={{ filter: moving ? 'blur(0.7px)' : 'none' }}
                      >
                        {reel.path.map((sym, i) => {
                          const isWin = !spinning && i < ROWS && winningCells.has(`${r}-${i}`);
                          return (
                            <div key={i} className="flex items-center justify-center" style={{ height: CELL }}>
                              <motion.div
                                animate={isWin ? { scale: [1, 1.18, 1] } : { scale: 1 }}
                                transition={isWin ? { duration: 0.8, repeat: Infinity, ease: 'easeInOut' } : undefined}
                                className={`flex h-[85%] w-[78%] items-center justify-center rounded-xl ${isWin ? 'bg-gold/15 ring-1 ring-gold/60' : ''} ${
                                  !spinning && wins.length > 0 && i < ROWS && !isWin ? 'opacity-45' : ''
                                }`}
                              >
                                <SlotSymbolIcon id={sym} size={phone ? 34 : 44} />
                              </motion.div>
                            </div>
                          );
                        })}
                      </motion.div>
                      {tenseReel && (
                        <motion.div
                          className="pointer-events-none absolute inset-0 border-2 border-gold-bright"
                          animate={{ opacity: [0.3, 1, 0.3] }}
                          transition={{ duration: 0.5, repeat: Infinity }}
                        />
                      )}
                    </div>
                  );
                })}
                {/* Payline overlay: winning lines, or the hovered line as a preview */}
                <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${REELS * 100} ${ROWS * 100}`} preserveAspectRatio="none">
                  {!spinning &&
                    wins.map((w) => (
                      <motion.polyline
                        key={w.line}
                        points={linePoints(w.line, w.count)}
                        fill="none"
                        stroke={LINE_COLORS[w.line]}
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                        initial={{ pathLength: 0, opacity: 0 }}
                        animate={{ pathLength: 1, opacity: 0.9 }}
                        transition={{ duration: 0.5 }}
                        style={{ filter: `drop-shadow(0 0 6px ${LINE_COLORS[w.line]})` }}
                      />
                    ))}
                  {previewLine !== null && (
                    <polyline
                      points={linePoints(previewLine)}
                      fill="none"
                      stroke={LINE_COLORS[previewLine]}
                      strokeWidth="4"
                      strokeDasharray="10 8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                      opacity="0.9"
                    />
                  )}
                </svg>
                <div className="pointer-events-none absolute inset-x-0 top-0 h-6 bg-gradient-to-b from-black/80 to-transparent" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-black/80 to-transparent" />
              </div>
            </div>
          </div>
          <div className="-ml-1 pt-6 max-md:hidden">
            <SlotLever onPull={() => void spin()} disabled={!running || spinning || !canAfford} />
          </div>
        </div>

        <ResultBanner result={banner} />

        {nearMiss && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            onMouseEnter={() => setPreviewLine(nearMiss.line)}
            onMouseLeave={() => setPreviewLine(null)}
            className="flex max-w-[720px] items-center gap-3 rounded-xl border border-gold/30 bg-gold/[0.06] px-3 py-2 text-sm text-muted"
          >
            <LineDiagram line={nearMiss.line} />
            <span>
              Knapp! {nearMiss.count}× {SYMBOL_BY_ID[nearMiss.symbol].name} auf Linie {nearMiss.line + 1} – zählt aber nicht, weil die Reihe erst auf Walze {nearMiss.start + 1}{' '}
              beginnt. Gewinne müssen <strong className="text-text">ganz links</strong> anfangen.
            </span>
          </motion.div>
        )}

        {wins.length > 0 && !spinning && (
          <div className="flex w-full max-w-[720px] flex-col gap-1.5">
            {wins.map((w) => (
              <motion.div
                key={w.line}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                onMouseEnter={() => setPreviewLine(w.line)}
                onMouseLeave={() => setPreviewLine(null)}
                className="flex items-center gap-3 rounded-xl border border-line bg-white/[0.03] px-3 py-2 text-sm"
              >
                <LineDiagram line={w.line} />
                <span className="text-muted">
                  Linie {w.line + 1} <span className="text-faint">({LINE_NAMES[w.line]})</span>
                </span>
                <span className="flex items-center gap-1 font-semibold">
                  {w.count}×
                  {Array.from({ length: w.count }).map((_, i) => (
                    <SlotSymbolIcon key={i} id={w.symbol} size={16} />
                  ))}
                  <span className="ml-1">{SYMBOL_BY_ID[w.symbol].name}</span>
                </span>
                <span className="ml-auto font-mono text-muted">×{w.multiplier}</span>
                <span className="font-mono font-bold text-win">+{fmt((lastStake * w.multiplier) / PAYLINES.length)}</span>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-4">
        <ActionDock>
          <BetSelector value={bet} onChange={setBet} disabled={spinning} label="Einsatz pro Dreh" />
          <div className="flex justify-between text-sm text-muted max-md:text-xs">
            <span>5 Gewinnlinien · Einsatz in 5er-Schritten</span>
            <span className="shrink-0 whitespace-nowrap font-mono text-text">{fmt(lineBet)} / Linie</span>
          </div>
          {!canAfford && !spinning && (
            <p className="rounded-lg border border-lose/30 bg-lose/10 px-3 py-2 text-xs text-lose">
              Für Slots brauchst du mindestens {Math.max(minBet, LINES)} Coins (1 Coin pro Linie).
            </p>
          )}
          <Button variant="gold" size="lg" onClick={() => void spin()} disabled={!running || spinning || !canAfford} silent>
            {spinning ? 'Walzen drehen …' : phone ? 'Drehen' : 'Drehen (oder Hebel ziehen)'}
          </Button>
          <p className="text-center text-xs text-faint max-md:hidden">Tipp: Leertaste startet den Dreh.</p>
        </ActionDock>

        <div className="panel rounded-2xl p-5">
          <div className="mb-3 text-xs uppercase tracking-[0.18em] text-muted">Gewinnlinien</div>
          <div className="grid grid-cols-5 gap-2">
            {PAYLINES.map((_, l) => (
              <button
                key={l}
                onMouseEnter={() => setPreviewLine(l)}
                onMouseLeave={() => setPreviewLine(null)}
                className="flex flex-col items-center gap-1 rounded-lg border border-line bg-black/20 p-1.5 transition hover:border-gold/40"
              >
                <LineDiagram line={l} />
                <span className="font-mono text-[10px] text-muted">{l + 1}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-faint">
            Ein Gewinn zählt, wenn gleiche Symbole auf einer Linie <strong className="text-muted">direkt ab der ersten Walze links</strong> nebeneinander liegen. Die Krone ist Wild und ersetzt jedes Symbol.
          </p>
        </div>

        <div className="panel rounded-2xl p-5">
          <div className="mb-3 text-xs uppercase tracking-[0.18em] text-muted">Gewinntabelle · × Linieneinsatz</div>
          <div className="grid grid-cols-[auto_repeat(4,minmax(0,1fr))] items-center gap-x-2 gap-y-1.5 text-sm">
            <span />
            {['2×', '3×', '4×', '5×'].map((h) => (
              <span key={h} className="text-center text-xs text-faint">{h}</span>
            ))}
            {[...SYMBOLS].reverse().map((s) => (
              <div key={s.id} className="contents">
                <span className="flex items-center justify-center" title={s.name}>
                  <SlotSymbolIcon id={s.id} size={22} />
                </span>
                {s.pays.map((p, i) => (
                  <span key={i} className={`text-center font-mono ${p ? 'text-gold-bright' : 'text-faint'}`}>{p || '–'}</span>
                ))}
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-faint">
            Jede Walze ist ein festes Band aus 38 Symbolen – seltene Symbole wie die 7 oder die Krone kommen nur ein- bis zweimal pro Band vor. Auszahlungsquote ca. 95,7 %.
          </p>
        </div>
      </div>
    </div>
  );
}

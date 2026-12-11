import { motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BetSelector, defaultBet } from '../../components/BetSelector';
import { Button } from '../../components/Button';
import { ResultBanner, makeResult, type RoundResult } from '../../components/ResultBanner';
import { useCasino, useSpeed } from '../../hooks/useCasino';
import { sfx } from '../../systems/SoundSystem';
import { SlotLever } from './SlotLever';
import { SlotSymbolIcon } from './SlotSymbolIcon';
import {
  PAYLINES,
  REELS,
  ROWS,
  SYMBOLS,
  evaluateGrid,
  randomSymbol,
  spinGrid,
  type Grid,
  type LineWin,
  type SymbolId,
} from './slotsLogic';

const CELL = 92; // px height of one symbol cell
const FILLER = 18; // random symbols scrolled past per reel
const LINE_COLORS = ['#ffe4a0', '#5ee1ff', '#ff6b8b', '#4fe39a', '#b38cff'];

interface ReelState {
  strip: SymbolId[];
  spinId: number;
}

export default function SlotsGame() {
  const { session, balance, minBet, running } = useCasino();
  const speed = useSpeed();
  const [bet, setBet] = useState(() => defaultBet(minBet, balance));
  const busy = useRef(false);
  const [grid, setGrid] = useState<Grid>(() => spinGrid());
  const [reels, setReels] = useState<ReelState[]>(() => grid.map((col) => ({ strip: col, spinId: 0 })));
  const [spinning, setSpinning] = useState(false);
  const [wins, setWins] = useState<LineWin[]>([]);
  const [banner, setBanner] = useState<RoundResult | null>(null);
  const spinCounter = useRef(0);

  const spin = useCallback(async () => {
    if (spinning || busy.current) return;
    busy.current = true;
    const tx = await session.beginRound('slots', bet);
    busy.current = false;
    if (!tx) return;
    const stake = bet;
    const next = spinGrid();
    const id = ++spinCounter.current;
    sfx.spin();
    setSpinning(true);
    setWins([]);
    setBanner(null);
    // Strip order top→bottom: [final 3][filler…][previous 3]. It animates from showing "previous" down to "final".
    setReels(
      next.map((col, r) => ({
        strip: [...col, ...Array.from({ length: FILLER + r * 4 }, randomSymbol), ...grid[r]],
        spinId: id,
      })),
    );

    const reelDur = (r: number) => (1.0 + r * 0.32) * speed;
    for (let r = 0; r < REELS; r++) setTimeout(() => sfx.reelStop(), reelDur(r) * 1000);

    setTimeout(() => {
      const outcome = evaluateGrid(next, stake);
      session.settleRound(tx, outcome.returned);
      setGrid(next);
      setReels(next.map((col) => ({ strip: col, spinId: id })));
      setWins(outcome.wins);
      setSpinning(false);
      const res = makeResult(stake, outcome.returned, {
        detail: outcome.wins.length ? `${outcome.wins.length} Linie${outcome.wins.length > 1 ? 'n' : ''}` : undefined,
        title: outcome.returned === 0 ? 'Kein Gewinn' : outcome.returned <= stake ? 'Kleiner Treffer' : undefined,
      });
      // A line hit that pays back less than (or exactly) the stake is shown neutrally.
      if (outcome.returned > 0 && outcome.returned <= stake) res.kind = 'push';
      setBanner(res);
      if (res.kind === 'bigwin') sfx.bigWin();
      else if (outcome.returned > 0) sfx.win();
    }, reelDur(REELS - 1) * 1000 + 120);
  }, [spinning, session, bet, grid, speed]);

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

  const lineBet = bet / PAYLINES.length;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div className="flex flex-col items-center gap-4">
        {/* Cabinet + lever */}
        <div className="flex w-full max-w-[700px] items-start">
        <div className="gold-border relative min-w-0 flex-1 rounded-[28px] p-3 sm:p-5">
          <div className="mb-3 flex items-center justify-between px-1">
            <span className="font-display text-lg font-bold tracking-[0.2em] text-gold-gradient">GOLDEN REELS</span>
            <span className="flex gap-1.5">
              {LINE_COLORS.map((c) => (
                <span key={c} className="h-2 w-2 rounded-full" style={{ background: c, opacity: spinning ? 1 : 0.5 }} />
              ))}
            </span>
          </div>
          <div
            className="relative grid overflow-hidden rounded-2xl bg-[linear-gradient(180deg,#0a090d,#15121b_50%,#0a090d)] shadow-[inset_0_0_40px_rgb(0_0_0/0.9)]"
            style={{ gridTemplateColumns: `repeat(${REELS}, minmax(0, 1fr))`, height: CELL * ROWS }}
          >
            {reels.map((reel, r) => (
              <div key={r} className="relative overflow-hidden border-r border-white/[0.06] last:border-r-0">
                <motion.div
                  key={`${reel.spinId}-${reel.strip.length}`}
                  initial={{ y: spinning ? -(reel.strip.length - ROWS) * CELL : 0 }}
                  animate={{ y: 0 }}
                  transition={
                    spinning
                      ? { duration: (1.0 + r * 0.32) * speed, ease: [0.25, 0.1, 0.2, 1.04] }
                      : { duration: 0 }
                  }
                  style={{ filter: spinning ? 'blur(0.6px)' : 'none' }}
                >
                  {reel.strip.map((sym, i) => {
                    const isWin = !spinning && i < ROWS && winningCells.has(`${r}-${i}`);
                    return (
                      <div key={i} className="flex items-center justify-center" style={{ height: CELL }}>
                        <motion.div
                          animate={isWin ? { scale: [1, 1.18, 1] } : { scale: 1 }}
                          transition={isWin ? { duration: 0.8, repeat: Infinity, ease: 'easeInOut' } : undefined}
                          className={`flex h-[78px] w-[78%] items-center justify-center rounded-xl ${
                            isWin ? 'bg-gold/15 ring-1 ring-gold/60' : ''
                          }`}
                        >
                          <SlotSymbolIcon id={sym} size={44} />
                        </motion.div>
                      </div>
                    );
                  })}
                </motion.div>
              </div>
            ))}
            {/* Payline overlay */}
            {!spinning && wins.length > 0 && (
              <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${REELS * 100} ${ROWS * 100}`} preserveAspectRatio="none">
                {wins.map((w) => (
                  <motion.polyline
                    key={w.line}
                    points={PAYLINES[w.line].slice(0, w.count).map((row, reel) => `${reel * 100 + 50},${row * 100 + 50}`).join(' ')}
                    fill="none"
                    stroke={LINE_COLORS[w.line]}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 0.85 }}
                    transition={{ duration: 0.5 }}
                    style={{ filter: `drop-shadow(0 0 6px ${LINE_COLORS[w.line]})` }}
                  />
                ))}
              </svg>
            )}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-6 bg-gradient-to-b from-black/80 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-black/80 to-transparent" />
          </div>
        </div>
        <div className="-ml-1 pt-6">
          <SlotLever onPull={() => void spin()} disabled={!running || spinning || bet > balance || bet < minBet} />
        </div>
        </div>

        <ResultBanner result={banner} />

        {wins.length > 0 && !spinning && (
          <div className="flex flex-wrap justify-center gap-2 text-sm">
            {wins.map((w) => (
              <span key={w.line} className="flex items-center gap-2 rounded-full border border-line bg-white/[0.03] px-3 py-1">
                <span className="h-2 w-2 rounded-full" style={{ background: LINE_COLORS[w.line] }} />
                Linie {w.line + 1}: {w.count}× <SlotSymbolIcon id={w.symbol} size={16} />
                <span className="font-mono text-gold">×{w.multiplier}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-4">
        <div className="panel flex flex-col gap-4 rounded-2xl p-5">
          <BetSelector value={bet} onChange={setBet} disabled={spinning} label="Einsatz pro Dreh" />
          <div className="flex justify-between text-sm text-muted">
            <span>5 Gewinnlinien</span>
            <span className="font-mono">{lineBet.toLocaleString('de-AT', { maximumFractionDigits: 2 })} / Linie</span>
          </div>
          <Button variant="gold" size="lg" onClick={() => void spin()} disabled={!running || spinning || bet > balance || bet < minBet} silent>
            {spinning ? 'Walzen drehen …' : 'Drehen (oder Hebel ziehen)'}
          </Button>
          <p className="text-center text-xs text-faint">Tipp: Leertaste startet den Dreh.</p>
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
            Gewinne zählen von links nach rechts auf 5 Linien. Die Krone ist Wild und ersetzt jedes Symbol. Auszahlungsquote ca. 95,7 %.
          </p>
        </div>
      </div>
    </div>
  );
}

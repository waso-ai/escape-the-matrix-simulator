import { motion } from 'framer-motion';
import { Bomb, Gem, HandCoins } from 'lucide-react';
import { useRef, useState } from 'react';
import { ActionDock } from '../../components/ActionDock';
import { BetSelector, defaultBet } from '../../components/BetSelector';
import { Button } from '../../components/Button';
import { ResultBanner, makeResult, type RoundResult } from '../../components/ResultBanner';
import { useCasino } from '../../hooks/useCasino';
import { useLostRound } from '../../hooks/useLostRound';
import type { RoundData, RoundView } from '../../shared/rounds';
import { GAME_BY_ID } from '../../shared/games';
import { formatCoins } from '../../systems/EconomySystem';
import { sfx } from '../../systems/SoundSystem';
import { MINES_TILES, minesMultiplier } from '../../shared/logic/mines';

const MINE_OPTIONS = [1, 3, 5, 10, 15, 20, 24];
const CAP = GAME_BY_ID.mines.maxMultiplier;

export default function MinesGame() {
  const { session, balance, minBet, running } = useCasino();
  const [bet, setBet] = useState(() => defaultBet(minBet, balance));
  const [mineCount, setMineCount] = useState(3);
  const [mines, setMines] = useState<Set<number>>(new Set());
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [active, setActive] = useState(false);
  const [exploded, setExploded] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [banner, setBanner] = useState<RoundResult | null>(null);
  const tx = useRef<string | null>(null);
  const stakeRef = useRef(0);
  const busy = useRef(false);

  const safe = revealed.size;
  const mult = Math.min(CAP, minesMultiplier(mineCount, safe));
  const nextMult = Math.min(CAP, minesMultiplier(mineCount, safe + 1));

  const show = (round: RoundView, data: Extract<RoundData, { game: 'mines' }>) => {
    if (data.revealed.length > revealed.size) sfx.chip();
    setRevealed(new Set(data.revealed));
    if (!round.done) return;
    tx.current = null;
    session.finish(round.tx);
    setMines(new Set(data.mines ?? []));
    setExploded(data.hit);
    setActive(false);
    setShowAll(true);
    const title = data.hit !== null ? 'Mine getroffen!' : data.revealed.length > revealed.size ? 'Alle Diamanten!' : 'Ausgezahlt';
    const res = makeResult(round.wager, round.returned, { title });
    setBanner(res);
    round.returned > round.wager ? (res.kind === 'bigwin' ? sfx.bigWin() : sfx.win()) : sfx.lose();
  };

  useLostRound(tx, active, () => {
    tx.current = null;
    setActive(false);
  });

  const start = async () => {
    if (active || busy.current) return;
    busy.current = true;
    const round = await session.play({ game: 'mines', count: mineCount }, bet);
    busy.current = false;
    if (round?.data.game !== 'mines') return;
    tx.current = round.tx;
    stakeRef.current = round.wager;
    setMines(new Set());
    setRevealed(new Set());
    setExploded(null);
    setShowAll(false);
    setActive(true);
    setBanner(null);
    sfx.chip();
  };

  const decide = async (action: { a: 'reveal'; tile: number } | { a: 'cashout' }) => {
    if (!active || busy.current || !tx.current || (action.a === 'reveal' && revealed.has(action.tile))) return;
    busy.current = true;
    const round = await session.act(tx.current, action);
    busy.current = false;
    if (round?.data.game === 'mines') show(round, round.data);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div className="panel flex flex-col items-center gap-5 rounded-[28px] p-5 max-md:gap-2 max-md:p-3 sm:p-8">
        <div className="grid w-full max-w-[460px] grid-cols-5 gap-2.5 max-md:max-w-[330px] max-md:gap-2">
          {Array.from({ length: MINES_TILES }).map((_, i) => {
            const isMine = mines.has(i);
            const open = revealed.has(i) || (showAll && mines.size > 0);
            return (
              <motion.button
                key={i}
                whileHover={active && !revealed.has(i) ? { y: -3 } : undefined}
                whileTap={active ? { scale: 0.92 } : undefined}
                onClick={() => void decide({ a: 'reveal', tile: i })}
                disabled={!active || revealed.has(i)}
                className={`relative flex aspect-square items-center justify-center rounded-xl border transition-colors ${
                  open
                    ? isMine
                      ? exploded === i
                        ? 'border-lose bg-lose/30'
                        : 'border-lose/30 bg-lose/10'
                      : revealed.has(i)
                        ? 'border-win/50 bg-win/15'
                        : 'border-white/10 bg-white/[0.03]'
                    : 'border-line bg-surface-3 hover:border-gold/40'
                } ${active ? 'cursor-pointer' : 'cursor-default'}`}
                aria-label={`Feld ${i + 1}`}
              >
                {open && (
                  <motion.span initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
                    {isMine ? (
                      <Bomb size={26} className="text-lose" />
                    ) : (
                      <Gem size={26} className={revealed.has(i) ? 'text-[#5ee1ff] drop-shadow-[0_0_8px_rgb(94_225_255/0.7)]' : 'text-white/25'} />
                    )}
                  </motion.span>
                )}
              </motion.button>
            );
          })}
        </div>
        <ResultBanner result={banner} />
      </div>

      <div className="flex flex-col gap-4">
      <ActionDock>
        {!active ? (
          <>
            <BetSelector value={bet} onChange={setBet} />
            <div>
              <div className="mb-2 text-xs uppercase tracking-[0.18em] text-muted max-md:mb-1 max-md:text-[10px]">Anzahl Minen</div>
              <div className="flex flex-wrap gap-1.5">
                {MINE_OPTIONS.map((m) => (
                  <button
                    key={m}
                    onClick={() => setMineCount(m)}
                    className={`rounded-full border px-3 py-1 font-mono text-xs font-bold transition max-md:h-11 max-md:min-w-0 max-md:flex-1 max-md:px-0 ${
                      mineCount === m ? 'border-gold bg-gold/15 text-gold-bright' : 'border-line text-muted hover:border-gold/40'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <Button variant="gold" size="lg" onClick={() => void start()} disabled={!running || bet > balance || bet < minBet} silent>
              Runde starten
            </Button>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl border border-line bg-black/30 p-3">
                <div className="text-[11px] uppercase tracking-wider text-muted">Aktuell</div>
                <div className="font-mono text-lg font-bold text-gold-bright">×{mult.toLocaleString('de-AT', { maximumFractionDigits: 2 })}</div>
              </div>
              <div className="rounded-xl border border-line bg-black/30 p-3">
                <div className="text-[11px] uppercase tracking-wider text-muted">Nächster</div>
                <div className="font-mono text-lg font-bold text-text">×{nextMult.toLocaleString('de-AT', { maximumFractionDigits: 2 })}</div>
              </div>
            </div>
            <Button variant="gold" size="lg" onClick={() => void decide({ a: 'cashout' })} disabled={safe === 0}>
              <HandCoins size={18} /> Auszahlen · {formatCoins(Math.floor(stakeRef.current * mult))}
            </Button>
          </>
        )}
      </ActionDock>
      <p className="text-xs leading-relaxed text-faint md:px-2">
          Decke Felder auf: Diamanten erhöhen den Multiplikator, eine Mine beendet die Runde. Mehr Minen = höheres Risiko, höhere Gewinne. RTP 97 %.
        </p>
      </div>
    </div>
  );
}

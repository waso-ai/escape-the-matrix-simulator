import { motion } from 'framer-motion';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useRef, useState } from 'react';
import { ActionDock } from '../../components/ActionDock';
import { BetSelector, defaultBet } from '../../components/BetSelector';
import { Button } from '../../components/Button';
import { ResultBanner, makeResult, type RoundResult } from '../../components/ResultBanner';
import { useCasino, useSpeed } from '../../hooks/useCasino';
import { formatCoins } from '../../systems/EconomySystem';
import { sfx } from '../../systems/SoundSystem';
import { MAX_CHANCE, MIN_CHANCE, dicePayout, multiplier, winChance, type DiceMode } from '../../shared/logic/dice';

export default function DiceGame() {
  const { session, balance, minBet, running } = useCasino();
  const state = { balance };
  const level = { minBet };
  const busy = useRef(false);
  const speed = useSpeed();
  const [bet, setBet] = useState(() => defaultBet(minBet, balance));
  const [mode, setMode] = useState<DiceMode>('under');
  const [target, setTarget] = useState(50);
  const [rolling, setRolling] = useState(false);
  const [display, setDisplay] = useState<number | null>(null);
  const [lastWin, setLastWin] = useState<boolean | null>(null);
  const [banner, setBanner] = useState<RoundResult | null>(null);
  const [history, setHistory] = useState<{ roll: number; win: boolean }[]>([]);

  const chance = winChance(mode, target);
  const mult = multiplier(chance);
  // Keep the target inside the allowed chance window for the selected mode.
  const minTarget = mode === 'under' ? MIN_CHANCE : 100 - MAX_CHANCE;
  const maxTarget = mode === 'under' ? MAX_CHANCE : 100 - MIN_CHANCE;

  const switchMode = (m: DiceMode) => {
    if (rolling || m === mode) return;
    sfx.click();
    setMode(m);
    setTarget(100 - target); // keep the same win chance
  };

  const roll = async () => {
    if (rolling || busy.current) return;
    busy.current = true;
    const round = await session.play({ game: 'dice', mode, target }, bet);
    busy.current = false;
    if (round?.data.game !== 'dice') return;
    const { tx, returned, wager: stake } = round;
    const { roll: result, win } = round.data;
    setRolling(true);
    setBanner(null);
    setLastWin(null);
    const total = 900 * speed;
    const shuffle = window.setInterval(() => {
      setDisplay(Math.floor(Math.random() * 10000) / 100); // cosmetic only
      if (Math.random() < 0.35) sfx.tick();
    }, 50);
    window.setTimeout(() => {
      window.clearInterval(shuffle);
      session.finish(tx);
      setDisplay(result);
      setLastWin(win);
      setRolling(false);
      setHistory((h) => [{ roll: result, win }, ...h].slice(0, 12));
      const res = makeResult(stake, returned, { detail: `Wurf ${result.toFixed(2)}` });
      setBanner(res);
      if (res.kind === 'bigwin') sfx.bigWin();
      else if (win) sfx.win();
      else sfx.lose();
    }, total);
  };

  const trackGradient =
    mode === 'under'
      ? `linear-gradient(90deg, #4fe39a 0%, #4fe39a ${target}%, #ff6b6b ${target}%, #ff6b6b 100%)`
      : `linear-gradient(90deg, #ff6b6b 0%, #ff6b6b ${target}%, #4fe39a ${target}%, #4fe39a 100%)`;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div className="panel flex flex-col gap-8 rounded-[28px] p-6 max-md:gap-4 max-md:p-4 sm:p-10">
        <div className="flex flex-col items-center gap-2">
          <motion.div
            key={lastWin === null ? 'n' : `${display}`}
            initial={lastWin === null ? false : { scale: 1.25 }}
            animate={{ scale: 1 }}
            className={`font-mono text-6xl font-bold tabular sm:text-8xl ${
              lastWin === null ? 'text-text' : lastWin ? 'text-win drop-shadow-[0_0_24px_rgb(79_227_154/0.5)]' : 'text-lose'
            }`}
          >
            {display === null ? '––.––' : display.toFixed(2)}
          </motion.div>
          <div className="text-sm text-muted">
            Gewinnt bei Wurf {mode === 'under' ? '<' : '≥'} <span className="font-mono font-bold text-text">{target}</span>
          </div>
        </div>

        <div className="relative pt-8">
          {display !== null && !rolling && (
            <motion.div
              className="absolute top-0 -translate-x-1/2"
              initial={{ left: '50%', opacity: 0 }}
              animate={{ left: `${display}%`, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 200, damping: 22 }}
            >
              <div className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold text-ink ${lastWin ? 'bg-win' : 'bg-lose'}`}>{display.toFixed(2)}</div>
              <div className={`mx-auto h-0 w-0 border-x-[6px] border-t-[6px] border-x-transparent ${lastWin ? 'border-t-win' : 'border-t-lose'}`} />
            </motion.div>
          )}
          <input
            type="range"
            min={1}
            max={99}
            value={target}
            disabled={rolling}
            onChange={(e) => setTarget(Math.min(maxTarget, Math.max(minTarget, Number(e.target.value))))}
            className="gold-range w-full"
            style={{ background: trackGradient }}
            aria-label="Zielzahl"
          />
          <div className="mt-2 flex justify-between font-mono text-xs text-faint">
            <span>0</span>
            <span>25</span>
            <span>50</span>
            <span>75</span>
            <span>100</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Multiplikator', value: `×${mult.toLocaleString('de-AT', { maximumFractionDigits: 4 })}` },
            { label: 'Gewinnchance', value: `${chance}%` },
            { label: 'Mögl. Gewinn', value: formatCoins(dicePayout(bet, chance)) },
          ].map((s) => (
            <div key={s.label} className="rounded-xl border border-line bg-black/30 p-3 text-center max-md:px-1 max-md:py-2">
              <div className="text-[11px] uppercase tracking-[0.14em] text-muted max-md:text-[10px] max-md:tracking-normal">{s.label}</div>
              <div className="mt-1 font-mono text-lg font-bold text-gold-bright">{s.value}</div>
            </div>
          ))}
        </div>

        <ResultBanner result={banner} />
      </div>

      <div className="flex flex-col gap-4">
        <ActionDock>
          <BetSelector value={bet} onChange={setBet} disabled={rolling} />
          <div className="grid grid-cols-2 gap-2">
            <Button variant={mode === 'under' ? 'dark' : 'ghost'} className={mode === 'under' ? '!border-gold/60 text-gold-bright' : ''} onClick={() => switchMode('under')} disabled={rolling}>
              <ArrowDown size={16} /> Unter
            </Button>
            <Button variant={mode === 'over' ? 'dark' : 'ghost'} className={mode === 'over' ? '!border-gold/60 text-gold-bright' : ''} onClick={() => switchMode('over')} disabled={rolling}>
              <ArrowUp size={16} /> Über
            </Button>
          </div>
          <Button variant="gold" size="lg" onClick={() => void roll()} disabled={!running || rolling || bet > state.balance || bet < level.minBet} silent>
            {rolling ? 'Würfelt …' : 'Würfeln'}
          </Button>
        </ActionDock>
        <div className="panel rounded-2xl p-5">
          <div className="mb-3 text-xs uppercase tracking-[0.18em] text-muted">Letzte Würfe</div>
          <div className="flex flex-wrap gap-1.5">
            {history.length === 0 && <span className="text-sm text-faint">Noch keine Würfe</span>}
            {history.map((h, i) => (
              <span key={history.length - i} className={`rounded-md px-2 py-1 font-mono text-xs font-bold ${h.win ? 'bg-win/15 text-win' : 'bg-lose/10 text-lose'}`}>
                {h.roll.toFixed(2)}
              </span>
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-faint">
            Wurf zwischen 0,00 und 99,99. Wähle Ziel und Richtung: je kleiner die Chance, desto höher der Multiplikator. Hausvorteil 1 %.
          </p>
        </div>
      </div>
    </div>
  );
}

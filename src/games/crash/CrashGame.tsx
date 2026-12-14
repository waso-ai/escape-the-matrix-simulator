import { motion } from 'framer-motion';
import { HandCoins, Rocket } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ActionDock } from '../../components/ActionDock';
import { BetSelector, defaultBet } from '../../components/BetSelector';
import { Button } from '../../components/Button';
import { ResultBanner, makeResult, type RoundResult } from '../../components/ResultBanner';
import { useCasino, useSpeed } from '../../hooks/useCasino';
import { formatCoins } from '../../systems/EconomySystem';
import { sfx } from '../../systems/SoundSystem';
import { useLostRound } from '../../hooks/useLostRound';
import type { RoundView } from '../../shared/rounds';
import { CRASH_GROWTH, CRASH_MAX, crashPayout, multiplierAt } from '../../shared/logic/crash';

type Phase = 'idle' | 'flying' | 'crashed' | 'cashed';

const fmt = (m: number) => m.toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function CrashGame() {
  const { session, balance, minBet, running } = useCasino();
  const speed = useSpeed();
  const [bet, setBet] = useState(() => defaultBet(minBet, balance));
  const [auto, setAuto] = useState('2');
  const [phase, setPhase] = useState<Phase>('idle');
  const [mult, setMult] = useState(1);
  const [crashAt, setCrashAt] = useState<number | null>(null);
  const [cashedAt, setCashedAt] = useState<number | null>(null);
  const [points, setPoints] = useState<{ t: number; m: number }[]>([]);
  const [banner, setBanner] = useState<RoundResult | null>(null);
  const [history, setHistory] = useState<number[]>([]);

  const tx = useRef<string | null>(null);
  const stakeRef = useRef(0);
  const growthRef = useRef(CRASH_GROWTH);
  const startRef = useRef(0);
  const frame = useRef(0);
  const unsubscribe = useRef<() => void>(() => {});
  const busy = useRef(false);
  const doneRef = useRef(true);
  const [leaving, setLeaving] = useState(false);

  const stop = () => {
    doneRef.current = true;
    cancelAnimationFrame(frame.current);
    unsubscribe.current();
    tx.current = null;
    setLeaving(false);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => stop, []);

  useLostRound(tx, phase === 'flying', () => {
    stop();
    setPhase('idle');
  });

  /** The round is over — decided by the round engine, never by this screen. */
  const settle = (round: RoundView) => {
    if (doneRef.current || round.data.game !== 'crash' || !round.done) return;
    const { cashedAt: at, crashPoint } = round.data;
    const point = crashPoint ?? 1;
    stop();
    session.finish(round.tx);
    setCrashAt(point);
    setCashedAt(at);
    setMult(at ?? point);
    setPhase(at === null ? 'crashed' : 'cashed');
    setHistory((h) => [point, ...h].slice(0, 14));
    const res = makeResult(round.wager, round.returned, at === null ? { title: 'Abgestürzt!', detail: `bei ×${fmt(point)}` } : { title: 'Ausgestiegen', detail: `bei ×${fmt(at)}` });
    setBanner(res);
    if (at === null) sfx.lose();
    else res.kind === 'bigwin' ? sfx.bigWin() : sfx.win();
  };

  const liveMult = () => Math.min(CRASH_MAX, multiplierAt((performance.now() - startRef.current) / 1000, growthRef.current));

  const start = async () => {
    if (busy.current || phase === 'flying') return;
    busy.current = true;
    const target = Number(auto.replace(',', '.'));
    const round = await session.play({ game: 'crash', auto: Number.isFinite(target) && target >= 1.01 ? target : null, fast: speed < 1 }, bet);
    busy.current = false;
    if (round?.data.game !== 'crash') return;
    tx.current = round.tx;
    stakeRef.current = round.wager;
    growthRef.current = round.data.growth;
    doneRef.current = false;
    startRef.current = performance.now();
    setPhase('flying');
    setMult(1);
    setCrashAt(null);
    setCashedAt(null);
    setBanner(null);
    setPoints([{ t: 0, m: 1 }]);
    sfx.spin();
    unsubscribe.current = session.onRound(round.tx, settle);

    const loop = () => {
      if (doneRef.current) return;
      const t = (performance.now() - startRef.current) / 1000;
      const m = liveMult();
      setMult(m);
      setPoints((p) => (p.length > 400 ? [...p.filter((_, i) => i % 2 === 0), { t, m }] : [...p, { t, m }]));
      frame.current = requestAnimationFrame(loop);
    };
    frame.current = requestAnimationFrame(loop);
  };

  const manualCashOut = async () => {
    if (phase !== 'flying' || doneRef.current || leaving || !tx.current) return;
    setLeaving(true);
    const round = await session.act(tx.current, { a: 'cashout', at: liveMult() });
    if (round) settle(round);
    else setLeaving(false);
  };

  // Graph geometry
  const maxT = Math.max(6, points.length ? points[points.length - 1].t * 1.15 : 6);
  const maxM = Math.max(2, mult * 1.25);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${(p.t / maxT) * 600},${300 - ((p.m - 1) / (maxM - 1)) * 270}`).join(' ');
  const last = points[points.length - 1];
  const tip = last ? { x: (last.t / maxT) * 600, y: 300 - ((last.m - 1) / (maxM - 1)) * 270 } : { x: 0, y: 300 };
  const color = phase === 'crashed' ? '#ff6b6b' : phase === 'cashed' ? '#4fe39a' : '#e9c46a';

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div className="panel relative flex flex-col gap-4 overflow-hidden rounded-[28px] p-5 max-md:gap-2 max-md:p-3 sm:p-7">
        <div className="relative h-[230px] w-full md:h-[320px] overflow-hidden rounded-2xl border border-line bg-[linear-gradient(180deg,#0d0b12,#15111d)]">
          <svg viewBox="0 0 600 310" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
            {[0.25, 0.5, 0.75].map((f) => (
              <line key={f} x1="0" x2="600" y1={300 - f * 270} y2={300 - f * 270} stroke="rgb(255 255 255 / 0.05)" />
            ))}
            {path && (
              <>
                <path d={`${path} L${tip.x},300 L0,300 Z`} fill={color} opacity="0.12" />
                <path d={path} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </>
            )}
          </svg>
          {phase !== 'idle' && (
            <motion.div
              className="absolute"
              style={{ left: `${(tip.x / 600) * 100}%`, top: `${(tip.y / 310) * 100}%`, translateX: '-50%', translateY: '-50%' }}
              animate={phase === 'crashed' ? { scale: [1, 1.8, 0], rotate: 90 } : { scale: 1 }}
            >
              <Rocket size={30} style={{ color }} className="-rotate-45 drop-shadow-[0_0_10px_currentColor]" />
            </motion.div>
          )}
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <motion.div
              className="font-mono text-6xl font-bold tabular sm:text-7xl"
              style={{ color, textShadow: `0 0 30px ${color}66` }}
              animate={phase === 'crashed' ? { x: [0, -8, 8, -4, 0] } : {}}
            >
              ×{fmt(cashedAt ?? mult)}
            </motion.div>
            <div className="mt-2 text-sm text-muted">
              {phase === 'idle' && 'Setze deinen Einsatz und starte die Rakete'}
              {phase === 'flying' && `Möglicher Gewinn: ${formatCoins(crashPayout(stakeRef.current, mult))} Coins`}
              {phase === 'crashed' && `Abgestürzt bei ×${fmt(crashAt ?? 1)}`}
              {phase === 'cashed' && crashAt && `Wäre bei ×${fmt(crashAt)} abgestürzt`}
            </div>
          </div>
        </div>
        <ResultBanner result={banner} />
        <div className="flex flex-wrap gap-1.5">
          {history.map((h, i) => (
            <span key={history.length - i} className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${h >= 2 ? 'bg-win/15 text-win' : 'bg-lose/10 text-lose'}`}>
              ×{fmt(h)}
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-4">
      <ActionDock>
        {phase === 'flying' ? (
          <Button variant="gold" size="lg" className="h-20 text-lg max-md:h-16" onClick={() => void manualCashOut()} disabled={leaving} silent>
            <HandCoins size={22} /> Aussteigen · {formatCoins(crashPayout(stakeRef.current, mult))}
          </Button>
        ) : (
          <>
            <BetSelector value={bet} onChange={setBet} />
            <div className="max-md:flex max-md:items-center max-md:gap-3">
              <label className="mb-2 block text-xs uppercase tracking-[0.18em] text-muted max-md:mb-0 max-md:flex-1 max-md:text-[11px] max-md:tracking-normal" htmlFor="crash-auto">
                Automatisch aussteigen bei ×
              </label>
              <input
                id="crash-auto"
                inputMode="decimal"
                value={auto}
                onChange={(e) => setAuto(e.target.value.replace(/[^0-9.,]/g, ''))}
                placeholder="leer = manuell"
                className="h-11 w-full rounded-xl border border-line bg-black/40 px-3 max-md:w-32 font-mono text-lg font-bold text-gold-bright outline-none focus:border-gold/50"
              />
            </div>
            <Button variant="gold" size="lg" onClick={() => void start()} disabled={!running || bet > balance || bet < minBet} silent>
              <Rocket size={18} /> Abheben
            </Button>
          </>
        )}
      </ActionDock>
      <p className="text-xs leading-relaxed text-faint md:px-2">
          Der Multiplikator steigt, bis die Rakete abstürzt. Steig vorher aus, um deinen Einsatz × Multiplikator zu gewinnen. Etwa 3 % der Runden stürzen sofort ab. RTP 97 %.
        </p>
      </div>
    </div>
  );
}

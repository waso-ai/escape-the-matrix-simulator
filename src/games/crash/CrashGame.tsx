import { motion } from 'framer-motion';
import { HandCoins, Rocket } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BetSelector, defaultBet } from '../../components/BetSelector';
import { Button } from '../../components/Button';
import { ResultBanner, makeResult, type RoundResult } from '../../components/ResultBanner';
import { useCasino, useSpeed } from '../../hooks/useCasino';
import { formatCoins } from '../../systems/EconomySystem';
import { sfx } from '../../systems/SoundSystem';
import { CRASH_GROWTH, CRASH_MAX, crashPayout, drawCrashPoint, multiplierAt, timeToReach } from './crashLogic';

type Phase = 'idle' | 'flying' | 'crashed' | 'cashed';

const fmt = (m: number) => m.toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function CrashGame() {
  const { session, balance, minBet, running } = useCasino();
  const speed = useSpeed();
  const growth = CRASH_GROWTH / speed;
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
  const crashRef = useRef(1);
  const startRef = useRef(0);
  const timers = useRef<number[]>([]);
  const frame = useRef(0);
  const busy = useRef(false);
  const doneRef = useRef(true);

  useEffect(
    () => () => {
      timers.current.forEach((t) => window.clearTimeout(t));
      cancelAnimationFrame(frame.current);
    },
    [],
  );

  const stopTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    cancelAnimationFrame(frame.current);
  };

  const cashOut = (at: number) => {
    if (doneRef.current) return;
    doneRef.current = true;
    stopTimers();
    const m = Math.min(at, CRASH_MAX);
    const returned = crashPayout(stakeRef.current, m);
    if (tx.current) session.settleRound(tx.current, returned);
    tx.current = null;
    setCashedAt(m);
    setMult(m);
    setPhase('cashed');
    setHistory((h) => [crashRef.current, ...h].slice(0, 14));
    const res = makeResult(stakeRef.current, returned, { title: 'Ausgestiegen', detail: `bei ×${fmt(m)}` });
    setBanner(res);
    res.kind === 'bigwin' ? sfx.bigWin() : sfx.win();
    // Keep showing where it would have crashed.
    setCrashAt(crashRef.current);
  };

  const crash = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    stopTimers();
    if (tx.current) session.settleRound(tx.current, 0);
    tx.current = null;
    setMult(crashRef.current);
    setCrashAt(crashRef.current);
    setPhase('crashed');
    setHistory((h) => [crashRef.current, ...h].slice(0, 14));
    setBanner(makeResult(stakeRef.current, 0, { title: 'Abgestürzt!', detail: `bei ×${fmt(crashRef.current)}` }));
    sfx.lose();
  };

  const start = async () => {
    if (busy.current || phase === 'flying') return;
    busy.current = true;
    const id = await session.beginRound('crash', bet);
    busy.current = false;
    if (!id) return;
    tx.current = id;
    stakeRef.current = bet;
    const point = drawCrashPoint();
    crashRef.current = point;
    doneRef.current = false;
    startRef.current = performance.now();
    setPhase('flying');
    setMult(1);
    setCrashAt(null);
    setCashedAt(null);
    setBanner(null);
    setPoints([{ t: 0, m: 1 }]);
    sfx.spin();

    // Settlement runs on timers, so it also works when the tab is in the background.
    // Auto cash-out is scheduled first so it wins a tie with the crash (target ≤ crash point pays).
    const target = Math.floor(Number(auto.replace(',', '.')) * 100) / 100;
    if (Number.isFinite(target) && target >= 1.01 && target <= point) {
      timers.current.push(window.setTimeout(() => cashOut(target), timeToReach(target, growth) * 1000));
    }
    timers.current.push(window.setTimeout(crash, timeToReach(point, growth) * 1000));

    const loop = () => {
      const t = (performance.now() - startRef.current) / 1000;
      const m = Math.min(multiplierAt(t, growth), crashRef.current);
      setMult(m);
      setPoints((p) => (p.length > 400 ? [...p.filter((_, i) => i % 2 === 0), { t, m }] : [...p, { t, m }]));
      if (!doneRef.current) frame.current = requestAnimationFrame(loop);
    };
    frame.current = requestAnimationFrame(loop);
  };

  const manualCashOut = () => {
    if (phase !== 'flying' || doneRef.current) return;
    const t = (performance.now() - startRef.current) / 1000;
    const m = multiplierAt(t, growth);
    if (m >= crashRef.current) return crash();
    cashOut(m);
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
      <div className="panel relative flex flex-col gap-4 overflow-hidden rounded-[28px] p-5 sm:p-7">
        <div className="relative h-[320px] w-full overflow-hidden rounded-2xl border border-line bg-[linear-gradient(180deg,#0d0b12,#15111d)]">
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

      <div className="panel flex flex-col gap-4 rounded-2xl p-5">
        {phase === 'flying' ? (
          <Button variant="gold" size="lg" className="h-20 text-lg" onClick={manualCashOut} silent>
            <HandCoins size={22} /> Aussteigen · {formatCoins(crashPayout(stakeRef.current, mult))}
          </Button>
        ) : (
          <>
            <BetSelector value={bet} onChange={setBet} />
            <div>
              <label className="mb-2 block text-xs uppercase tracking-[0.18em] text-muted" htmlFor="crash-auto">
                Automatisch aussteigen bei ×
              </label>
              <input
                id="crash-auto"
                value={auto}
                onChange={(e) => setAuto(e.target.value.replace(/[^0-9.,]/g, ''))}
                placeholder="leer = manuell"
                className="h-11 w-full rounded-xl border border-line bg-black/40 px-3 font-mono text-lg font-bold text-gold-bright outline-none focus:border-gold/50"
              />
            </div>
            <Button variant="gold" size="lg" onClick={() => void start()} disabled={!running || bet > balance || bet < minBet} silent>
              <Rocket size={18} /> Abheben
            </Button>
          </>
        )}
        <p className="text-xs leading-relaxed text-faint">
          Der Multiplikator steigt, bis die Rakete abstürzt. Steig vorher aus, um deinen Einsatz × Multiplikator zu gewinnen. Etwa 3 % der Runden stürzen sofort ab. RTP 97 %.
        </p>
      </div>
    </div>
  );
}

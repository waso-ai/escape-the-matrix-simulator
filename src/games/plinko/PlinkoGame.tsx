import { motion } from 'framer-motion';
import { useState } from 'react';
import { ActionDock } from '../../components/ActionDock';
import { BetSelector, defaultBet } from '../../components/BetSelector';
import { Button } from '../../components/Button';
import { ResultBanner, makeResult, type RoundResult } from '../../components/ResultBanner';
import { useCasino, useSpeed } from '../../hooks/useCasino';
import { sfx } from '../../systems/SoundSystem';
import { PLINKO_MULTIPLIERS, PLINKO_ROWS } from '../../shared/logic/plinko';

const W = 600;
const TOP = 40;
const ROW_H = 34;
const SPACING = W / 14;
const BOTTOM = TOP + PLINKO_ROWS * ROW_H;

interface Ball {
  id: number;
  xs: number[];
  ys: number[];
  bucket: number;
}

function bucketColor(m: number) {
  if (m >= 9) return '#ff6b8b';
  if (m >= 2) return '#f2b33d';
  if (m >= 1) return '#e9c46a';
  return '#5d6673';
}

let ballSerial = 0;

export default function PlinkoGame() {
  const { session, balance, minBet, running } = useCasino();
  const speed = useSpeed();
  const [bet, setBet] = useState(() => defaultBet(minBet, balance));
  const [balls, setBalls] = useState<Ball[]>([]);
  const [hit, setHit] = useState<{ bucket: number; id: number } | null>(null);
  const [banner, setBanner] = useState<RoundResult | null>(null);
  const [pending, setPending] = useState(0);

  const drop = async () => {
    const round = await session.play({ game: 'plinko' }, bet);
    if (round?.data.game !== 'plinko') return;
    const { tx, returned, wager: stake } = round;
    const { path, bucket } = round.data;
    const xs = [W / 2];
    const ys = [TOP - 24];
    let rights = 0;
    path.forEach((dir, r) => {
      rights += dir;
      xs.push(W / 2 + (rights - (r + 1) / 2) * SPACING);
      ys.push(TOP + r * ROW_H + ROW_H * 0.6);
    });
    xs.push(W / 2 + (bucket - 6) * SPACING);
    ys.push(BOTTOM + 22);
    const ball: Ball = { id: ++ballSerial, xs, ys, bucket };
    setBalls((b) => [...b, ball]);
    setPending((p) => p + 1);
    sfx.chip();
    const duration = (PLINKO_ROWS * 0.13 + 0.25) * speed;
    const ticks = window.setInterval(() => sfx.tick(), (duration * 1000) / PLINKO_ROWS);
    window.setTimeout(() => {
      window.clearInterval(ticks);
      session.finish(tx);
      setBalls((b) => b.filter((x) => x.id !== ball.id));
      setPending((p) => p - 1);
      setHit({ bucket, id: ball.id });
      setBanner(makeResult(stake, returned, { detail: `×${PLINKO_MULTIPLIERS[bucket].toLocaleString('de-AT')}` }));
      returned > stake ? (PLINKO_MULTIPLIERS[bucket] >= 9 ? sfx.bigWin() : sfx.win()) : sfx.reelStop();
    }, duration * 1000);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div className="panel flex flex-col items-center gap-3 rounded-[28px] p-4 sm:p-6">
        <svg viewBox={`0 0 ${W} ${BOTTOM + 50}`} className="w-full max-w-[620px]">
          <defs>
            <radialGradient id="pk-ball" cx="0.35" cy="0.3" r="0.7">
              <stop offset="0" stopColor="#fff" />
              <stop offset="0.5" stopColor="#ffe4a0" />
              <stop offset="1" stopColor="#c9973c" />
            </radialGradient>
          </defs>
          {Array.from({ length: PLINKO_ROWS }).map((_, r) =>
            Array.from({ length: r + 3 }).map((__, j) => (
              <circle key={`${r}-${j}`} cx={W / 2 + (j - (r + 2) / 2) * SPACING} cy={TOP + r * ROW_H} r="4" fill="#f4eee1" opacity="0.75" />
            )),
          )}
          {PLINKO_MULTIPLIERS.map((m, k) => {
            const x = W / 2 + (k - 6) * SPACING;
            const isHit = hit?.bucket === k;
            return (
              <motion.g key={`${k}-${isHit ? hit?.id : 0}`} initial={isHit ? { y: 8 } : false} animate={{ y: 0 }}>
                <rect x={x - SPACING / 2 + 2} y={BOTTOM + 8} width={SPACING - 4} height="30" rx="6" fill={bucketColor(m)} opacity={isHit ? 1 : 0.75} />
                <text x={x} y={BOTTOM + 28} textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="11" fill="#0b0a0f">
                  {m}×
                </text>
              </motion.g>
            );
          })}
          {balls.map((b) => (
            <motion.circle
              key={b.id}
              r="8"
              fill="url(#pk-ball)"
              initial={{ cx: b.xs[0], cy: b.ys[0] }}
              animate={{ cx: b.xs, cy: b.ys }}
              transition={{ duration: (PLINKO_ROWS * 0.13 + 0.25) * speed, ease: 'linear' }}
              style={{ filter: 'drop-shadow(0 0 6px rgb(233 196 106 / 0.8))' }}
            />
          ))}
        </svg>
        <ResultBanner result={banner} />
      </div>

      <ActionDock>
        <BetSelector value={bet} onChange={setBet} />
        <Button variant="gold" size="lg" onClick={() => void drop()} disabled={!running || bet > balance || bet < minBet || pending >= 5} silent>
          Kugel fallen lassen
        </Button>
        <p className="text-center text-xs text-faint max-md:hidden">Bis zu 5 Kugeln gleichzeitig · {PLINKO_ROWS} Reihen · RTP ≈ 97,5 %</p>
      </ActionDock>
    </div>
  );
}

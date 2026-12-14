import { motion } from 'framer-motion';
import { Snowflake, Timer } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { isActive } from '../shared/glitch';
import { useCasino, useTimeLeft } from '../hooks/useCasino';
import { sfx } from '../systems/SoundSystem';

export function formatClock(ms: number) {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Level countdown. Calm gold above 60 s, pulsing amber below 60 s,
 * shaking red with a ring for the last 10 seconds.
 */
export function TimerDisplay({ size = 'lg' }: { size?: 'lg' | 'sm' }) {
  const { session, run } = useCasino();
  const left = useTimeLeft();
  const running = run.status === 'running';
  const pct = run.timeLimitMs > 0 ? left / run.timeLimitMs : 0;
  const warn = running && left <= 60_000;
  const crit = running && left <= 10_000;
  const lastSecond = useRef(Math.ceil(left / 1000));

  useEffect(() => {
    const sec = Math.ceil(left / 1000);
    if (crit && sec !== lastSecond.current && sec > 0) sfx.tick();
    lastSecond.current = sec;
  }, [left, crit]);

  const frozen = running && run.glitch?.kind === 'freeze' && isActive(run.glitch, session.getPlayMs());
  const color = frozen ? '#7fdcff' : crit ? '#ff5a6e' : warn ? '#ffb347' : 'var(--level-accent)';
  const R = size === 'lg' ? 34 : 15;
  const C = 2 * Math.PI * R;
  const box = size === 'lg' ? 84 : 38;

  return (
    <motion.div
      className={`relative flex items-center gap-3 ${size === 'lg' ? 'rounded-2xl border px-4 py-2.5' : 'rounded-full border px-2.5 py-1'} ${
        crit ? 'border-lose/60 bg-lose/10' : warn ? 'border-[#ffb347]/50 bg-[#ffb347]/10' : 'border-line bg-black/30'
      }`}
      animate={crit ? { x: [0, -2, 2, -1, 1, 0], scale: [1, 1.04, 1] } : warn ? { scale: [1, 1.025, 1] } : { scale: 1, x: 0 }}
      transition={crit ? { duration: 0.5, repeat: Infinity } : warn ? { duration: 1, repeat: Infinity } : { duration: 0.2 }}
      aria-label={`Verbleibende Zeit ${formatClock(left)}`}
    >
      <svg width={box} height={box} viewBox={`0 0 ${box} ${box}`} className="-rotate-90">
        <circle cx={box / 2} cy={box / 2} r={R} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth={size === 'lg' ? 6 : 3.5} />
        <circle
          cx={box / 2}
          cy={box / 2}
          r={R}
          fill="none"
          stroke={color}
          strokeWidth={size === 'lg' ? 6 : 3.5}
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - pct)}
          style={{ transition: 'stroke-dashoffset 0.15s linear, stroke 0.4s', filter: `drop-shadow(0 0 6px ${color})` }}
        />
      </svg>
      {size === 'lg' ? (
        <div className="absolute left-4 top-2.5 flex h-[84px] w-[84px] items-center justify-center">
          {frozen ? <Snowflake size={22} style={{ color }} /> : <Timer size={20} style={{ color }} />}
        </div>
      ) : null}
      <div>
        {size === 'lg' && <div className="text-[11px] uppercase tracking-[0.2em] text-muted">{frozen ? 'Eingefroren' : running ? 'Restzeit' : 'Zeitlimit'}</div>}
        <div
          className={`font-mono font-bold tabular ${size === 'lg' ? 'text-4xl' : 'text-base'}`}
          style={{ color, textShadow: crit ? '0 0 18px rgb(255 90 110 / 0.8)' : undefined }}
        >
          {formatClock(left)}
        </div>
      </div>
      {crit && (
        <motion.span
          className="pointer-events-none absolute inset-0 rounded-[inherit] border-2 border-lose"
          animate={{ opacity: [0.8, 0], scale: [1, 1.15] }}
          transition={{ duration: 1, repeat: Infinity }}
        />
      )}
    </motion.div>
  );
}

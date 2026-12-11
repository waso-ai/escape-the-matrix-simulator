import { Target } from 'lucide-react';
import { useCasino } from '../hooks/useCasino';
import { formatCoins } from '../systems/EconomySystem';
import { HardcoreBadge } from './HardcoreToggle';
import { LevelBadge } from './LevelBadge';
import { LevelProgress } from './LevelProgress';
import { TimerDisplay } from './TimerDisplay';

/** Level status strip: badge, big timer, shared balance and progress towards the target. */
export function LevelHud() {
  const { view, run } = useCasino();
  const level = view.level;
  return (
    <div className="gold-border relative grid items-center gap-4 overflow-hidden rounded-[24px] p-4 sm:grid-cols-[auto_auto_minmax(0,1fr)] sm:p-5">
      <div className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full opacity-25 blur-3xl" style={{ background: 'var(--level-accent)' }} />
      <div className="relative flex items-center gap-3">
        <LevelBadge level={level} size={56} />
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-muted">
            Level {level.id} · {view.mode === 'multi' ? 'Koop' : 'Solo'}
            {view.hardcore && <HardcoreBadge />}
          </div>
          <div className="font-display text-2xl font-black" style={{ color: 'var(--level-accent)' }}>
            {level.name}
          </div>
        </div>
      </div>
      <div className="relative">
        <TimerDisplay />
      </div>
      <div className="relative">
        <div className="mb-1 flex items-center gap-1.5 text-xs uppercase tracking-[0.18em] text-muted">
          <Target size={13} /> {view.mode === 'multi' ? 'Gemeinsames Ziel' : 'Ziel'}: <span className="font-mono text-text">{formatCoins(run.target)}</span>
        </div>
        <LevelProgress balance={run.balance} startCapital={run.startCapital} target={run.target} />
      </div>
    </div>
  );
}

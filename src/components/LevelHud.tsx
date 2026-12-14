import { Target } from 'lucide-react';
import { useCasino } from '../hooks/useCasino';
import { useIsPhone } from '../hooks/useMedia';
import { formatCoins } from '../systems/EconomySystem';
import { RedPillBadge } from './PillChoice';
import { LevelBadge } from './LevelBadge';
import { LevelProgress } from './LevelProgress';
import { TimerDisplay } from './TimerDisplay';

/** Level status strip: badge, big timer, shared balance and progress towards the target. */
export function LevelHud() {
  const { view, run } = useCasino();
  const level = view.level;
  const phone = useIsPhone();
  if (phone) {
    return (
      <div className="gold-border flex h-14 items-center gap-2.5 rounded-2xl px-2.5">
        <LevelBadge level={level} size={34} />
        <TimerDisplay size="sm" />
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
            <span className="truncate font-bold" style={{ color: 'var(--level-accent)' }}>
              {level.name}
            </span>
            <span className="shrink-0 font-mono text-text">Ziel {formatCoins(run.target)}</span>
          </div>
          <LevelProgress balance={run.balance} startCapital={run.startCapital} target={run.target} compact />
        </div>
      </div>
    );
  }
  return (
    <div className="gold-border relative grid items-center gap-4 overflow-hidden rounded-[24px] p-4 sm:grid-cols-[auto_auto_minmax(0,1fr)] sm:p-5">
      <div className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full opacity-25 blur-3xl" style={{ background: 'var(--level-accent)' }} />
      <div className="relative flex items-center gap-3">
        <LevelBadge level={level} size={56} />
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-muted">
            Level {level.id} · {view.daily ? 'Tages-Challenge' : view.mode === 'multi' ? 'Koop' : 'Solo'}
            {view.hardcore && <RedPillBadge />}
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
          <Target size={13} /> {view.mode === 'multi' && !view.daily ? 'Gemeinsames Ziel' : 'Ziel'}: <span className="font-mono text-text">{formatCoins(run.target)}</span>
        </div>
        <LevelProgress balance={run.balance} startCapital={run.startCapital} target={run.target} />
      </div>
    </div>
  );
}

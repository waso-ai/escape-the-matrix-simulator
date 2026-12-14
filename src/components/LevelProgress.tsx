import { motion } from 'framer-motion';
import { formatCoins } from '../systems/EconomySystem';

interface Props {
  balance: number;
  startCapital: number;
  target: number;
  compact?: boolean;
}

/** Progress from the attempt's start capital towards the level target. */
export function LevelProgress({ balance, startCapital, target, compact }: Props) {
  const span = target - startCapital;
  const pct = span > 0 ? Math.min(1, Math.max(0, (balance - startCapital) / span)) : 1;
  const missing = Math.max(0, target - balance);
  return (
    <div className="w-full">
      {!compact && (
        <div className="mb-2 flex items-end justify-between gap-3 text-sm">
          <span className="text-muted">
            {missing === 0 ? (
              'Ziel erreicht!'
            ) : (
              <>
                Noch <span className="font-mono font-bold text-text">{formatCoins(missing)}</span> Coins bis zum Ziel
              </>
            )}
          </span>
          <span className="shrink-0 whitespace-nowrap font-mono text-muted tabular">
            <span className="text-text">{formatCoins(balance)}</span> / {formatCoins(target)}
          </span>
        </div>
      )}
      <div
        className={`relative overflow-hidden rounded-full bg-white/[0.06] ${compact ? 'h-1.5' : 'h-3'}`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct * 100)}
      >
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ background: 'linear-gradient(90deg, var(--level-soft), var(--level-accent))', boxShadow: '0 0 16px var(--level-accent)' }}
          initial={false}
          animate={{ width: `${Math.max(pct * 100, pct > 0 ? 2 : 0)}%` }}
          transition={{ type: 'spring', stiffness: 80, damping: 20 }}
        />
      </div>
      {!compact && (
        <div className="mt-1.5 flex justify-between font-mono text-[11px] text-faint">
          <span>Start {formatCoins(startCapital)}</span>
          <span>{Math.round(pct * 100)}%</span>
        </div>
      )}
    </div>
  );
}

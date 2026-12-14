import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import { formatCoins } from '../systems/EconomySystem';
import { CoinIcon } from './CoinIcon';

interface Delta {
  id: number;
  value: number;
}

/** Animated balance pill with floating +/- deltas. */
export function BalanceDisplay({ balance, size = 'md' }: { balance: number; size?: 'md' | 'lg' }) {
  const shown = useAnimatedNumber(balance);
  const prev = useRef(balance);
  const [deltas, setDeltas] = useState<Delta[]>([]);

  useEffect(() => {
    const diff = balance - prev.current;
    prev.current = balance;
    if (diff === 0) return;
    const id = performance.now();
    setDeltas((d) => [...d.slice(-2), { id, value: diff }]);
    // No cleanup: the next change within 1.4 s would cancel it and the old number would stay forever.
    setTimeout(() => setDeltas((d) => d.filter((x) => x.id !== id)), 1400);
  }, [balance]);

  return (
    <div
      className={`relative flex items-center gap-2 rounded-full border border-gold/25 bg-black/40 ${
        size === 'lg' ? 'px-5 py-2.5' : 'px-3.5 py-1.5'
      }`}
    >
      <CoinIcon size={size === 'lg' ? 24 : 18} />
      <span
        className={`font-mono font-bold tabular text-gold-bright ${size === 'lg' ? 'text-2xl' : 'text-[15px]'}`}
        aria-label={`Kontostand ${formatCoins(balance)} Coins`}
      >
        {formatCoins(shown)}
      </span>
      <AnimatePresence>
        {deltas.map((d) => (
          <motion.span
            key={d.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 22 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
            className={`pointer-events-none absolute right-3 top-full font-mono text-sm font-bold ${
              d.value > 0 ? 'text-win' : 'text-lose'
            }`}
          >
            {d.value > 0 ? '+' : '−'}
            {formatCoins(Math.abs(d.value))}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}

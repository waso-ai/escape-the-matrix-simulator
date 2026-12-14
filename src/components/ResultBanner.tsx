import { AnimatePresence, motion } from 'framer-motion';
import { formatCoins } from '../systems/EconomySystem';

export interface RoundResult {
  id: number;
  kind: 'win' | 'lose' | 'push' | 'bigwin';
  title: string;
  /** Net change for the round (payout − stake). */
  net: number;
  detail?: string;
}

const tone = {
  win: 'border-win/40 bg-win/10 text-win',
  bigwin: 'border-gold/60 bg-gold/15 text-gold-bright shadow-[0_0_40px_-6px_rgb(233_196_106/0.6)]',
  lose: 'border-lose/30 bg-lose/10 text-lose',
  push: 'border-white/15 bg-white/5 text-muted',
};

export function ResultBanner({ result }: { result: RoundResult | null }) {
  return (
    <div className="flex min-h-[64px] max-md:min-h-[52px] items-center justify-center" aria-live="polite">
      <AnimatePresence mode="wait">
        {result && (
          <motion.div
            key={result.id}
            initial={{ opacity: 0, y: 10, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: result.kind === 'bigwin' ? [0.9, 1.08, 1] : 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 400, damping: 24 }}
            className={`flex items-center gap-3 rounded-2xl border px-5 py-2.5 max-md:gap-2 max-md:px-3 max-md:py-2 ${tone[result.kind]}`}
          >
            <span className="font-display text-lg font-bold tracking-wide">{result.title}</span>
            {result.net !== 0 && (
              <span className="font-mono text-lg font-bold">
                {result.net > 0 ? '+' : '−'}
                {formatCoins(Math.abs(result.net))}
              </span>
            )}
            {result.detail && <span className="text-sm text-muted">{result.detail}</span>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

let counter = 0;
export function makeResult(stake: number, payout: number, opts: { title?: string; detail?: string } = {}): RoundResult {
  const net = payout - stake;
  const kind: RoundResult['kind'] = net > 0 ? (net >= stake * 5 ? 'bigwin' : 'win') : net === 0 && payout > 0 ? 'push' : 'lose';
  const defaultTitle = { win: 'Gewonnen', bigwin: 'Großer Gewinn!', lose: 'Verloren', push: 'Unentschieden' }[kind];
  return { id: ++counter, kind, net, title: opts.title ?? defaultTitle, detail: opts.detail };
}

import { AnimatePresence, motion } from 'framer-motion';
import { Activity, Gift, Info, MessageCircle, Trophy, TrendingDown, TrendingUp } from 'lucide-react';
import type { FeedItem } from '../session/types';
import { formatCoins } from '../systems/EconomySystem';

const ICON = { win: TrendingUp, lose: TrendingDown, push: Activity, info: Info, quest: Trophy, bonus: Gift, chat: MessageCircle };
const TONE = {
  win: 'text-win',
  lose: 'text-lose',
  push: 'text-muted',
  info: 'text-muted',
  quest: 'text-[#b38cff]',
  bonus: 'text-gold-bright',
  chat: 'text-[#5ee1ff]',
};

export function ActivityFeed({ items, title = 'Aktivität', max = 12 }: { items: FeedItem[]; title?: string; max?: number }) {
  return (
    <div className="panel rounded-2xl p-4">
      <div className="mb-3 flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-muted">
        <Activity size={14} /> {title}
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-faint">Noch keine Aktionen.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          <AnimatePresence initial={false}>
            {items.slice(0, max).map((it) => {
              const Icon = ICON[it.kind];
              return (
                <motion.li
                  key={it.id}
                  layout
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex items-start gap-2 rounded-lg bg-white/[0.02] px-2.5 py-1.5 text-sm"
                >
                  <Icon size={15} className={`mt-0.5 shrink-0 ${TONE[it.kind]}`} />
                  <span className="min-w-0 flex-1 text-text/90">{it.text}</span>
                  {it.balance !== undefined && <span className="shrink-0 font-mono text-xs text-faint">= {formatCoins(it.balance)}</span>}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}

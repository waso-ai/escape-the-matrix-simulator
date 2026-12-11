import { motion } from 'framer-motion';
import { CheckCircle2, ScrollText } from 'lucide-react';
import type { QuestDef, QuestState, QuestTier } from '../shared/quests';
import { formatCompact } from '../systems/EconomySystem';
import { TokenIcon } from './TokenIcon';

const TIER: Record<QuestTier, { label: string; cls: string }> = {
  easy: { label: 'Leicht', cls: 'border-win/40 text-win' },
  medium: { label: 'Mittel', cls: 'border-[#ffb347]/50 text-[#ffb347]' },
  hard: { label: 'Schwer', cls: 'border-lose/50 text-lose' },
  coop: { label: 'Koop', cls: 'border-[#5ee1ff]/50 text-[#5ee1ff]' },
  level: { label: 'Level', cls: 'border-gold/50 text-gold' },
};

export interface QuestRow {
  def: QuestDef;
  state?: QuestState;
  /** Token reward after bonuses. */
  reward: number;
}

export function QuestPanel({ title = 'Quests', rows, footer }: { title?: string; rows: QuestRow[]; footer?: React.ReactNode }) {
  return (
    <div className="panel rounded-[28px] p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted">
          <ScrollText size={15} /> {title}
        </h2>
      </div>
      <ul className="flex flex-col gap-2.5">
        {rows.map(({ def, state, reward }, i) => {
          const progress = state?.progress ?? 0;
          const done = state?.done ?? false;
          const pct = Math.min(1, progress / def.goal);
          return (
            <motion.li
              key={def.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              className={`rounded-2xl border p-3.5 ${done ? 'border-win/30 bg-win/[0.06]' : 'border-line bg-white/[0.02]'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full border px-2 py-px text-[10px] font-bold uppercase tracking-wider ${TIER[def.tier].cls}`}>{TIER[def.tier].label}</span>
                    <span className="font-semibold text-text">{def.title}</span>
                  </div>
                  <p className="mt-1 text-sm text-muted">{def.description}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1 rounded-full border border-[#a67cff]/40 bg-[#a67cff]/10 px-2.5 py-1 font-mono text-sm font-bold text-[#d9c7ff]">
                  +{reward} <TokenIcon size={14} />
                </div>
              </div>
              <div className="mt-2.5 flex items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <motion.div
                    className={`h-full rounded-full ${done ? 'bg-win' : 'bg-[#a67cff]'}`}
                    initial={false}
                    animate={{ width: `${pct * 100}%` }}
                    transition={{ type: 'spring', stiffness: 90, damping: 20 }}
                  />
                </div>
                {done ? (
                  <span className="flex items-center gap-1 text-xs font-bold text-win">
                    <CheckCircle2 size={14} /> Erledigt
                  </span>
                ) : (
                  <span className="font-mono text-xs text-faint">
                    {formatCompact(progress)} / {formatCompact(def.goal)}
                  </span>
                )}
              </div>
            </motion.li>
          );
        })}
      </ul>
      {footer}
    </div>
  );
}

import { AnimatePresence, motion } from 'framer-motion';
import { Trophy } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { TokenIcon } from './TokenIcon';

export interface Toast {
  id: number | string;
  title: string;
  reward: number;
  kind?: 'achievement';
}

function ToastCard({ toast, onDone }: { toast: Toast; onDone: () => void }) {
  const cb = useRef(onDone);
  cb.current = onDone;
  useEffect(() => {
    const t = window.setTimeout(() => cb.current(), 3800);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 60, scale: 0.9 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 40 }}
      transition={{ type: 'spring', stiffness: 380, damping: 28 }}
      className="relative flex w-80 items-center gap-3 overflow-hidden rounded-2xl border border-[#a67cff]/50 bg-[#140f22]/95 p-3.5 shadow-[0_20px_50px_-15px_rgb(120_80_220/0.6)] backdrop-blur"
    >
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#a67cff]/20">
        <Trophy size={22} className="text-[#d9c7ff]" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[11px] uppercase tracking-[0.18em] text-[#b38cff]">{toast.kind === 'achievement' ? 'Erfolg freigeschaltet' : 'Quest erfüllt'}</div>
        <div className="truncate font-semibold text-text">{toast.title}</div>
      </div>
      <div className={`relative flex items-center gap-1 font-mono text-lg font-bold text-[#e9dcff] ${toast.reward > 0 ? '' : 'hidden'}`}>
        +{toast.reward}
        <TokenIcon size={20} />
        {[0, 1, 2, 3].map((i) => (
          <motion.span
            key={i}
            className="absolute right-0 top-0"
            initial={{ opacity: 1, x: 0, y: 0, scale: 0.6 }}
            animate={{ opacity: 0, x: (i - 1.5) * 18, y: -36 - i * 6, scale: 1 }}
            transition={{ duration: 1.1, delay: 0.15 + i * 0.08 }}
          >
            <TokenIcon size={12} />
          </motion.span>
        ))}
      </div>
      <motion.div
        className="absolute bottom-0 left-0 h-0.5 bg-[#a67cff]"
        initial={{ width: '100%' }}
        animate={{ width: '0%' }}
        transition={{ duration: 3.8, ease: 'linear' }}
      />
    </motion.div>
  );
}

export function QuestToasts({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: Toast['id']) => void }) {
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[70] max-md:bottom-[calc(var(--dock-h,0px)+0.75rem)] max-md:right-3 flex flex-col gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <ToastCard key={t.id} toast={t} onDone={() => onDismiss(t.id)} />
        ))}
      </AnimatePresence>
    </div>
  );
}

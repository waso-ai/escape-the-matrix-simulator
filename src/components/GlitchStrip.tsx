import { AnimatePresence, motion } from 'framer-motion';
import { Coins, Dices, ShieldCheck, Snowflake, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useCasino, useGlitch } from '../hooks/useCasino';
import { GLITCHES, glitchText, type GlitchKind } from '../shared/glitch';
import { formatCoins } from '../systems/EconomySystem';
import { sfx } from '../systems/SoundSystem';

const ICON: Record<GlitchKind, LucideIcon> = { doubleWin: Coins, freeze: Snowflake, table: Dices, refund: ShieldCheck, halfWin: TriangleAlert };

/** One line under the header (or on top of the fullscreen casino): which rule is broken, and for how long. */
export function GlitchStrip() {
  const { run } = useCasino();
  const state = useGlitch();
  const g = state?.glitch;

  // What the event has just brought in (or cost).
  const bonus = run.lastGlitchBonus;
  const seen = useRef(bonus?.n ?? 0);
  const [flash, setFlash] = useState<number | null>(null);
  useEffect(() => {
    if (!bonus || bonus.n === seen.current) {
      seen.current = bonus?.n ?? 0;
      return;
    }
    seen.current = bonus.n;
    setFlash(bonus.amount);
    const t = window.setTimeout(() => setFlash(null), 2500);
    return () => window.clearTimeout(t);
  }, [bonus]);

  const def = g && GLITCHES[g.kind];
  const good = def ? def.good : (flash ?? 0) > 0;
  const Icon = g ? ICON[g.kind] : Coins;
  return (
    <AnimatePresence initial={false}>
      {(g || flash !== null) && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 34, opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className={`relative overflow-hidden border-t font-semibold ${good ? 'border-[#3dff8b]/30 bg-[#06170d] text-[#a9ffc9]' : 'border-lose/40 bg-[#1d0a0d] text-[#ffc0c6]'}`}
          role="status"
        >
          <div className="mx-auto flex h-[34px] max-w-7xl items-center gap-2 px-4 text-[13px] sm:px-6">
            <Icon size={15} className="shrink-0" />
            {g && def ? (
              <>
                <span className="glitch-text shrink-0" data-text={def.title}>
                  {def.title}
                </span>
                <span className="min-w-0 flex-1 truncate font-normal opacity-80">{glitchText(g)}</span>
                {flash !== null && <Amount value={flash} />}
                <span className="shrink-0 font-mono tabular">{state!.active ? `${Math.ceil(state!.leftMs / 1000)} s` : 'gleich'}</span>
              </>
            ) : (
              <>
                <span className="flex-1">Glitch-Bonus</span>
                {flash !== null && <Amount value={flash} />}
              </>
            )}
          </div>
          {g && state!.active && (
            <div className={`absolute bottom-0 left-0 h-0.5 ${good ? 'bg-[#3dff8b]' : 'bg-lose'}`} style={{ width: `${(state!.leftMs / (g.endsAt - g.startsAt)) * 100}%`, transition: 'width 0.25s linear' }} />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Amount({ value }: { value: number }) {
  return (
    <motion.span key={value} initial={{ scale: 1.5 }} animate={{ scale: 1 }} className="shrink-0 rounded-full bg-white/10 px-2 font-mono font-bold">
      {value > 0 ? '+' : '−'}
      {formatCoins(Math.abs(value))}
    </motion.span>
  );
}

/** Short picture disturbance whenever `signal` changes (new glitch, new level). */
export function GlitchFlash({ signal }: { signal: string }) {
  const last = useRef(signal);
  const mounted = useRef(Date.now());
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (last.current === signal) return;
    last.current = signal;
    if (Date.now() - mounted.current < 2500) return; // page just loaded: saved game or room arriving
    setRun((n) => n + 1);
    sfx.glitch();
  }, [signal]);
  if (run === 0) return null;
  return <div key={run} aria-hidden className="glitch-flash pointer-events-none fixed inset-0 z-[57]" />;
}

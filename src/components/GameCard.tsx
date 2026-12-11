import { motion } from 'framer-motion';
import { ArrowRight, Lock } from 'lucide-react';
import type { GameDefinition } from '../data/games';
import { getLevel } from '../shared/levels';
import { sfx } from '../systems/SoundSystem';

interface Props {
  game: GameDefinition;
  locked: boolean;
  index: number;
  onOpen?: () => void;
  /** Small "who plays this" chips (co-op). */
  players?: string[];
  compact?: boolean;
  isNew?: boolean;
}

export function GameCard({ game, locked, index, onOpen, players = [], compact, isNew }: Props) {
  const { Art } = game;
  const clickable = !locked && !!onOpen;
  return (
    <motion.button
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.05 * index, type: 'spring', stiffness: 220, damping: 26 }}
      whileHover={clickable ? { y: -6 } : undefined}
      whileTap={clickable ? { scale: 0.98 } : undefined}
      onClick={() => {
        if (!clickable) return;
        sfx.click();
        onOpen?.();
      }}
      aria-disabled={!clickable}
      className={`group gold-border relative flex flex-col overflow-hidden rounded-3xl text-left transition-shadow ${
        clickable ? 'hover:shadow-[0_24px_60px_-20px_rgb(233_196_106/0.35)]' : 'cursor-default'
      }`}
    >
      <div
        className={`relative flex items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_50%_80%,rgb(233_196_106/0.12),transparent_70%)] ${
          compact ? 'h-36' : 'h-48'
        }`}
      >
        <div className="absolute inset-x-8 bottom-0 h-px bg-gradient-to-r from-transparent via-gold/40 to-transparent" />
        <div className={`${compact ? 'h-28 w-28' : 'h-36 w-36'} transition-transform duration-500 group-hover:scale-105 ${locked ? 'opacity-20 grayscale' : ''}`}>
          <Art />
        </div>
        {locked && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/40 backdrop-blur-[2px]">
            <div className="rounded-full border border-gold/30 bg-black/60 p-3">
              <Lock size={20} className="text-gold" />
            </div>
            <span className="text-sm font-semibold text-muted">
              Ab Level {game.unlockLevel + 1} · {getLevel(game.unlockLevel).name}
            </span>
          </div>
        )}
        {isNew && !locked && (
          <span className="absolute left-3 top-3 rounded-full bg-gold px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-ink">Neu</span>
        )}
        {players.length > 0 && (
          <div className="absolute right-3 top-3 flex flex-col items-end gap-1">
            {players.map((p) => (
              <span key={p} className="rounded-full border border-[#5ee1ff]/50 bg-black/70 px-2 py-0.5 text-[11px] font-bold text-[#5ee1ff]">
                ● {p}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className={`flex items-end justify-between gap-3 ${compact ? 'p-4' : 'p-5'}`}>
        <div>
          <h3 className={`font-display font-bold tracking-wide text-text ${compact ? 'text-xl' : 'text-2xl'}`}>{game.name}</h3>
          <p className="mt-1 text-sm text-muted">{game.tagline}</p>
          {!compact && <span className="mt-3 inline-block rounded-full border border-line px-2.5 py-0.5 font-mono text-[11px] text-faint">{game.edge}</span>}
        </div>
        {clickable && (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gold/30 text-gold transition group-hover:border-gold group-hover:bg-gold group-hover:text-ink">
            <ArrowRight size={18} />
          </span>
        )}
      </div>
    </motion.button>
  );
}

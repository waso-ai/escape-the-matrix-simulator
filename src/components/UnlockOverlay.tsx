import { AnimatePresence, motion } from 'framer-motion';
import { LockOpen } from 'lucide-react';
import { useEffect } from 'react';
import type { GameDefinition } from '../data/games';
import { sfx } from '../systems/SoundSystem';
import { Button } from './Button';

/** "New game unlocked" reveal: the lock springs open and the card flies in. */
export function UnlockOverlay({ game, onClose, onPlay }: { game: GameDefinition | null; onClose: () => void; onPlay: () => void }) {
  useEffect(() => {
    if (game) sfx.bigWin();
  }, [game]);
  return (
    <AnimatePresence>
      {game && (
        <motion.div className="fixed inset-0 z-[65] flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            className="gold-border relative flex w-full max-w-sm flex-col items-center rounded-[32px] p-7 text-center"
            initial={{ scale: 0.6, rotate: -6, y: 40 }}
            animate={{ scale: 1, rotate: 0, y: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 16 }}
          >
            <motion.div
              className="absolute -top-7 flex h-14 w-14 items-center justify-center rounded-full border border-gold bg-ink"
              initial={{ rotate: 0, scale: 0.5 }}
              animate={{ rotate: [0, -25, 15, 0], scale: 1 }}
              transition={{ duration: 0.8, delay: 0.2 }}
            >
              <LockOpen size={24} className="text-gold-bright" />
            </motion.div>
            <div className="mt-4 text-xs font-bold uppercase tracking-[0.3em] text-muted">Neues Spiel freigeschaltet</div>
            <motion.div
              className="my-5 h-40 w-40"
              initial={{ filter: 'grayscale(1) brightness(0.4)', scale: 0.8 }}
              animate={{ filter: 'grayscale(0) brightness(1)', scale: [0.8, 1.08, 1] }}
              transition={{ duration: 1, delay: 0.4 }}
            >
              <game.Art />
            </motion.div>
            <h2 className="font-display text-4xl font-black text-gold-gradient">{game.name}</h2>
            <p className="mt-2 text-sm text-muted">{game.tagline}</p>
            <div className="mt-6 flex gap-3">
              <Button variant="gold" onClick={onPlay}>
                Jetzt spielen
              </Button>
              <Button onClick={onClose}>Später</Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

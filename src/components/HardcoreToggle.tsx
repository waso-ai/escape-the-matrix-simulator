import { motion } from 'framer-motion';
import { Skull } from 'lucide-react';
import { sfx } from '../systems/SoundSystem';

interface Props {
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  disabledReason?: string;
  best?: number;
  coop?: boolean;
}

/** Switch for hardcore mode: a failed level sends the run back to level 1. */
export function HardcoreToggle({ on, onChange, disabled, disabledReason, best = 0, coop }: Props) {
  return (
    <div
      className={`relative flex items-center gap-3 overflow-hidden rounded-2xl border p-3.5 transition-colors ${
        on ? 'border-lose/60 bg-lose/10 shadow-[0_0_30px_-10px_rgb(255_107_107/0.6)]' : 'border-line bg-black/25'
      }`}
    >
      <motion.div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${on ? 'bg-lose/20 text-lose' : 'bg-white/5 text-muted'}`}
        animate={on ? { rotate: [0, -8, 8, 0] } : { rotate: 0 }}
        transition={{ duration: 0.5 }}
      >
        <Skull size={20} />
      </motion.div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`font-display text-base font-black tracking-wide ${on ? 'text-lose' : 'text-text'}`}>Hardcore-Modus</span>
          {best > 0 && <span className="rounded-full border border-lose/40 px-2 py-px text-[10px] font-bold uppercase text-lose">Rekord: Level {best}</span>}
        </div>
        <p className="text-xs leading-snug text-muted">
          {coop ? 'Scheitert ihr an einem Level, startet ihr beide' : 'Scheiterst du an einem Level, startest du'} wieder bei <strong className="text-text">Level 1</strong>. Spiele werden neu freigeschaltet, Tokens und Upgrades bleiben.
          {disabled && disabledReason && <span className="block text-faint">{disabledReason}</span>}
        </p>
      </div>
      <button
        role="switch"
        aria-checked={on}
        aria-label="Hardcore-Modus"
        disabled={disabled}
        onClick={() => {
          sfx.click();
          onChange(!on);
        }}
        className={`relative h-7 min-h-0 w-12 after:absolute after:-inset-2.5 after:content-[""] shrink-0 rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${on ? 'border-lose/70 bg-lose/40' : 'border-line bg-white/5'}`}
      >
        <span className={`absolute top-0.5 h-5.5 w-5.5 rounded-full transition-all ${on ? 'left-[22px] bg-lose' : 'left-0.5 bg-muted'}`} />
      </button>
    </div>
  );
}

/** Small badge for HUDs. */
export function HardcoreBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-lose/60 bg-lose/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.15em] text-lose">
      <Skull size={11} /> Hardcore
    </span>
  );
}

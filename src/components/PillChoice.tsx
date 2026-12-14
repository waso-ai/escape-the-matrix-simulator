import { motion } from 'framer-motion';
import { useState } from 'react';
import { RED_PILL_TOKEN_PCT } from '../shared/quests';
import { sfx } from '../systems/SoundSystem';
import { Button } from './Button';
import { Modal } from './Modal';

const BLUE = '#4da3ff';
const RED = '#ff4d5e';

export function Pill({ red, size = 34 }: { red: boolean; size?: number }) {
  const c = red ? RED : BLUE;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="shrink-0" style={{ filter: `drop-shadow(0 3px 8px ${c}66)` }}>
      <g transform="rotate(-38 20 20)">
        <rect x="3" y="12" width="34" height="16" rx="8" fill={c} />
        <path d="M20 12h9a8 8 0 010 16h-9z" fill="#fff" opacity="0.22" />
        <rect x="7" y="14.5" width="20" height="3" rx="1.5" fill="#fff" opacity="0.55" />
      </g>
    </svg>
  );
}

interface Props {
  red: boolean;
  onChange: (red: boolean) => void;
  /** Taking the red pill later means starting over (solo), or is not possible at all (co-op). */
  levelIndex: number;
  disabled?: boolean;
  coop?: boolean;
  best?: number;
}

/** Blue pill = normal run, red pill = hardcore run with more tokens. */
export function PillChoice({ red, onChange, levelIndex, disabled, coop, best = 0 }: Props) {
  const [confirm, setConfirm] = useState(false);
  const redOff = !red && !!coop && levelIndex > 0;
  const pick = (v: boolean) => {
    if (v === red) return;
    sfx.click();
    if (v && levelIndex > 0) setConfirm(true);
    else onChange(v);
  };
  const back = coop ? 'Scheitert ihr, geht es für alle' : 'Scheiterst du, geht es';
  const options = [
    { red: false, name: 'Blaue Pille', sub: 'Normal' },
    { red: true, name: 'Rote Pille', sub: `+${RED_PILL_TOKEN_PCT} % Tokens` },
  ];
  return (
    <div>
      <div role="radiogroup" aria-label="Welche Pille?" className="grid grid-cols-2 gap-2">
        {options.map((o) => {
          const on = o.red === red;
          const c = o.red ? RED : BLUE;
          return (
            <button
              key={o.name}
              role="radio"
              aria-checked={on}
              disabled={disabled || (o.red && redOff)}
              onClick={() => pick(o.red)}
              className="relative flex items-center gap-2.5 rounded-2xl border p-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-45 sm:p-3"
              style={{ borderColor: on ? c : 'rgb(255 255 255 / 0.1)', background: on ? `${c}1f` : 'rgb(0 0 0 / 0.25)' }}
            >
              <motion.span animate={{ scale: on ? 1 : 0.85, opacity: on ? 1 : 0.6 }}>
                <Pill red={o.red} />
              </motion.span>
              <span className="min-w-0">
                <span className="block text-[15px] font-bold leading-tight" style={{ color: on ? c : undefined }}>
                  {o.name}
                </span>
                <span className="block text-xs text-muted">{o.sub}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        {red ? `${back} zurück zu Level 1. Tokens und Upgrades bleiben.` : coop ? 'Scheitert ihr, versucht ihr dasselbe Level noch einmal.' : 'Scheiterst du, versuchst du dasselbe Level noch einmal.'}
        {redOff && ' Die rote Pille gibt es nur bei Level 1.'}
        {disabled && ' Während eines Levels nicht änderbar.'}
        {best > 0 && ` Rekord mit roter Pille: Level ${best}.`}
      </p>
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Rote Pille nehmen?" width="max-w-md">
        <p className="text-sm leading-relaxed text-text/85">
          Mit der roten Pille beginnt ein neuer Run bei Level 1, dein Fortschritt bis Level {levelIndex + 1} geht verloren. Die Spiele schaltest du wieder frei. Tokens, Upgrades und Quests bleiben.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={() => setConfirm(false)}>Abbrechen</Button>
          <Button
            variant="danger"
            onClick={() => {
              setConfirm(false);
              onChange(true);
            }}
          >
            Neu bei Level 1 beginnen
          </Button>
        </div>
      </Modal>
    </div>
  );
}

/** Small badge for HUDs. */
export function RedPillBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-lose/60 bg-lose/15 px-2 py-0.5 text-xs font-bold text-lose">
      <Pill red size={13} /> Rote Pille
    </span>
  );
}

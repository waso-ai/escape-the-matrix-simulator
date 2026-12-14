import { useEffect, useState } from 'react';
import { useCasino } from '../hooks/useCasino';
import { clampBet, formatCompact } from '../systems/EconomySystem';
import { sfx } from '../systems/SoundSystem';
import { useIsPhone } from '../hooks/useMedia';
import { CoinIcon } from './CoinIcon';

interface Props {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  label?: string;
}

/** Stake picker: quick chips, ½ / ×2 / Max and a free numeric input. Always stays within legal limits. */
export function BetSelector({ value, onChange, disabled, label = 'Einsatz' }: Props) {
  const { balance, minBet: min } = useCasino();
  const phone = useIsPhone();
  const [text, setText] = useState(String(value));

  useEffect(() => setText(String(value)), [value]);

  // Keep the stake legal whenever the (possibly shared) balance changes.
  useEffect(() => {
    if (disabled) return;
    const legal = clampBet(value, balance, min);
    if (legal !== value && legal > 0) onChange(legal);
  }, [balance, min, value, disabled, onChange]);

  const set = (v: number) => {
    sfx.chip();
    onChange(clampBet(v, balance, min));
  };

  const chips = [1, 5, 10, 25, 100, 500].map((m) => m * min).filter((c) => c <= Math.max(balance, min));

  return (
    <div className="w-full" data-tour="bet">
      <div className="mb-2 flex items-center justify-between text-xs uppercase tracking-[0.18em] text-muted max-md:hidden">
        <span>{label}</span>
        <span className="normal-case tracking-normal text-faint">min. {formatCompact(min)}</span>
      </div>
      <div className="flex items-stretch gap-2">
        <div className="flex flex-1 items-center gap-2 rounded-xl border border-line bg-black/40 px-3 focus-within:border-gold/50">
          <CoinIcon size={18} />
          <input
            type="number"
            inputMode="numeric"
            min={min}
            max={balance}
            disabled={disabled}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              const n = Number(e.target.value);
              if (Number.isFinite(n) && n >= min && n <= balance) onChange(Math.floor(n));
            }}
            onBlur={() => onChange(clampBet(Number(text), balance, min))}
            className="h-11 w-full min-w-0 bg-transparent font-mono text-lg font-bold text-gold-bright outline-none disabled:opacity-50"
            aria-label={phone ? ` (mindestens ${min})` : label}
          />
        </div>
        {(['½', '×2', 'Max'] as const).map((op) => (
          <button
            key={op}
            disabled={disabled}
            onClick={() => set(op === '½' ? value / 2 : op === '×2' ? value * 2 : balance)}
            className="h-11 min-w-11 rounded-xl border border-line bg-white/[0.04] px-3 max-md:px-2 text-sm font-bold text-muted transition hover:border-gold/40 hover:text-gold-bright disabled:opacity-40"
          >
            {op}
          </button>
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5 max-md:hidden">
        {chips.map((c) => (
          <button
            key={c}
            disabled={disabled}
            onClick={() => set(c)}
            className={`rounded-full border px-3 py-1 font-mono text-xs font-bold transition disabled:opacity-40 ${
              value === c
                ? 'border-gold bg-gold/15 text-gold-bright'
                : 'border-line bg-white/[0.03] text-muted hover:border-gold/40 hover:text-text'
            }`}
          >
            {formatCompact(c)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Default stake for a game screen: 5× min bet, never more than the balance. */
export function defaultBet(minBet: number, balance: number) {
  return Math.max(minBet, Math.min(minBet * 5, balance));
}

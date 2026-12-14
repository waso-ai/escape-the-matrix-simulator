import { AnimatePresence, motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { useIsPhone } from '../../hooks/useMedia';
import { formatCompact } from '../../systems/EconomySystem';
import { colorOf, type BetKey, type BetMap } from '../../shared/logic/roulette';

interface Props {
  bets: BetMap;
  disabled: boolean;
  winningKeys: BetKey[];
  result: number | null;
  onPlace: (key: BetKey) => void;
  onRemove: (key: BetKey) => void;
}

const ROWS = [3, 2, 1]; // top row shows 3,6,9… bottom row 1,4,7…

export function RouletteBoard({ bets, disabled, winningKeys, result, onPlace, onRemove }: Props) {
  const phone = useIsPhone();
  const cell = (key: BetKey, content: ReactNode, className: string, style?: React.CSSProperties) => {
    const amount = bets[key];
    const won = winningKeys.includes(key);
    return (
      <button
        key={key}
        disabled={disabled}
        onClick={() => onPlace(key)}
        onContextMenu={(e) => {
          e.preventDefault();
          onRemove(key);
        }}
        style={style}
        className={`group relative flex items-center justify-center border border-gold/25 font-bold transition-colors disabled:cursor-not-allowed ${
          won ? 'z-10 ring-2 ring-gold-bright ring-inset' : ''
        } ${className} ${disabled ? '' : 'hover:brightness-125'}`}
      >
        {content}
        <AnimatePresence>
          {amount > 0 && (
            <motion.span
              key="chip"
              initial={{ scale: 0, y: -12, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.4, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 600, damping: 25 }}
              className="pointer-events-none absolute z-20 flex h-7 min-w-7 items-center justify-center rounded-full border-2 border-dashed border-white/70 bg-gradient-to-b from-gold-bright to-gold-deep px-1 font-mono text-[10px] font-extrabold text-ink shadow-[0_3px_6px_rgb(0_0_0/0.6)]"
            >
              {formatCompact(amount)}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
    );
  };

  const numberCell = (n: number) => {
    const color = colorOf(n);
    const isHit = result === n;
    return cell(
      `n:${n}`,
      <span
        className={`flex h-8 w-8 items-center justify-center rounded-full text-sm ${
          color === 'red' ? 'bg-roulette-red' : 'bg-roulette-black'
        } ${isHit ? 'ring-2 ring-gold-bright shadow-[0_0_16px_rgb(233_196_106/0.8)]' : ''}`}
      >
        {n}
      </span>,
      'h-12 text-text',
    );
  };

  // Phones: numbers in six columns, so every field is big enough for a finger.
  if (phone) {
    const label = (t: string) => <span className="text-xs">{t}</span>;
    const dot = (c: string, t: string) => (
      <span className="flex items-center gap-1.5 text-xs">
        <span className={`h-4 w-4 rotate-45 rounded-sm ring-1 ring-white/20 ${c}`} /> {t}
      </span>
    );
    return (
      <div className="felt grid grid-cols-6 rounded-2xl p-2 text-text">
        {cell('n:0', <span className={`flex h-8 w-16 items-center justify-center rounded-full bg-[#11875a] ${result === 0 ? 'ring-2 ring-gold-bright' : ''}`}>0</span>, 'col-span-6 h-11 rounded-t-xl')}
        {Array.from({ length: 36 }).map((_, i) => numberCell(i + 1))}
        {[1, 2, 3].map((d) => cell(`dozen:${d}`, label(`${d}. Dutzend`), 'col-span-2 h-11 text-gold-bright'))}
        {[1, 2, 3].map((c) => cell(`col:${c}`, label(`Kolonne ${c}`), 'col-span-2 h-11 text-gold'))}
        {cell('red', dot('bg-roulette-red', 'Rot'), 'col-span-2 h-11')}
        {cell('even', label('Gerade'), 'col-span-2 h-11')}
        {cell('low', label('1–18'), 'col-span-2 h-11')}
        {cell('black', dot('bg-roulette-black', 'Schwarz'), 'col-span-2 h-11 rounded-bl-xl')}
        {cell('odd', label('Ungerade'), 'col-span-2 h-11')}
        {cell('high', label('19–36'), 'col-span-2 h-11 rounded-br-xl')}
      </div>
    );
  }

  return (
    <div className="felt overflow-x-auto rounded-2xl p-3 sm:p-4">
      <div className="grid min-w-[580px] grid-cols-[44px_repeat(12,minmax(0,1fr))_44px] gap-0 text-text">
        {/* Zero spans all three number rows */}
        {cell(
          'n:0',
          <span className={`flex h-9 w-9 items-center justify-center rounded-full bg-[#11875a] ${result === 0 ? 'ring-2 ring-gold-bright' : ''}`}>0</span>,
          'rounded-l-xl',
          { gridRow: '1 / span 3' },
        )}
        {ROWS.map((row) => (
          <div key={row} className="contents">
            {Array.from({ length: 12 }).map((_, c) => numberCell(c * 3 + row))}
            {cell(`col:${row}`, <span className="text-xs text-gold">2:1</span>, row === 3 ? 'rounded-tr-xl' : row === 1 ? 'rounded-br-xl' : '')}
          </div>
        ))}

        {/* Dozens */}
        <div />
        {[1, 2, 3].map((d) =>
          cell(`dozen:${d}`, <span className="text-xs uppercase tracking-wider">{d}. Dutzend</span>, 'h-10 text-gold-bright', {
            gridColumn: `span 4`,
          }),
        )}
        <div />

        {/* Even-money bets */}
        <div />
        {cell('low', <span className="text-xs">1–18</span>, 'h-10 rounded-bl-xl', { gridColumn: 'span 2' })}
        {cell('even', <span className="text-xs">Gerade</span>, 'h-10', { gridColumn: 'span 2' })}
        {cell('red', <span className="h-5 w-8 rotate-45 scale-75 rounded-sm bg-roulette-red" aria-label="Rot" />, 'h-10', { gridColumn: 'span 2' })}
        {cell('black', <span className="h-5 w-8 rotate-45 scale-75 rounded-sm bg-roulette-black ring-1 ring-white/20" aria-label="Schwarz" />, 'h-10', {
          gridColumn: 'span 2',
        })}
        {cell('odd', <span className="text-xs">Ungerade</span>, 'h-10', { gridColumn: 'span 2' })}
        {cell('high', <span className="text-xs">19–36</span>, 'h-10 rounded-br-xl', { gridColumn: 'span 2' })}
        <div />
      </div>
    </div>
  );
}

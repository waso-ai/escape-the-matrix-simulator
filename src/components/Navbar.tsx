import { Settings, Users } from 'lucide-react';
import { useCasino } from '../hooks/useCasino';
import { formatCompact } from '../systems/EconomySystem';
import { BalanceDisplay } from './BalanceDisplay';
import { GlitchStrip } from './GlitchStrip';
import { LevelBadge } from './LevelBadge';
import { LevelProgress } from './LevelProgress';
import { TokenIcon } from './TokenIcon';

interface Props {
  onHome: () => void;
  onSettings: () => void;
  tokens: number;
  coopCode?: string;
}

export function Navbar({ onHome, onSettings, tokens, coopCode }: Props) {
  const { view, run } = useCasino();
  const level = view.level;
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:gap-4 sm:px-6">
        <button onClick={onHome} className="group flex items-center gap-2.5" aria-label="Zum Hauptmenü">
          <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden className="transition-transform duration-500 group-hover:rotate-[60deg]">
            <defs>
              <linearGradient id="logo-g" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff1c4" />
                <stop offset="0.5" stopColor="#e9c46a" />
                <stop offset="1" stopColor="#9c7428" />
              </linearGradient>
            </defs>
            <path d="M16 1l13 7.5v15L16 31 3 23.5v-15z" fill="none" stroke="url(#logo-g)" strokeWidth="2" />
            <path d="M16 8l3 6.5 6 .7-4.5 4.2 1.2 6L16 22.4l-5.7 3 1.2-6L7 15.2l6-.7z" fill="url(#logo-g)" />
          </svg>
          <span className="hidden flex-col leading-none lg:flex">
            <span className="font-display text-lg font-bold tracking-[0.16em] text-gold-gradient">ESCAPE THE MATRIX</span>
            <span className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.55em] text-muted">Simulator</span>
          </span>
        </button>
        {coopCode && (
          <span className="flex items-center gap-1.5 rounded-full border border-[#5ee1ff]/40 bg-[#5ee1ff]/10 px-2.5 py-1 font-mono text-xs font-bold text-[#5ee1ff]">
            <Users size={13} /> {coopCode}
          </span>
        )}

        <div className="ml-auto flex items-center gap-2.5 sm:gap-3">
          <div className="hidden items-center gap-2.5 md:flex">
            <LevelBadge level={level} size={34} />
            <div className="w-32">
              <div className="flex items-baseline justify-between">
                <span className="truncate text-sm font-bold" style={{ color: 'var(--level-accent)' }}>
                  {level.name}
                </span>
                <span className="text-[11px] text-faint">Lvl {level.id}</span>
              </div>
              <LevelProgress balance={run.balance} startCapital={run.startCapital} target={run.target} compact />
            </div>
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-[#a67cff]/30 bg-black/40 px-3 py-1.5" title="Tokens">
            <TokenIcon size={17} />
            <span className="font-mono text-[15px] font-bold text-[#e9dcff]">{formatCompact(tokens)}</span>
          </div>
          <BalanceDisplay key={view.mode} balance={run.balance} />
          <button
            onClick={onSettings}
            className="rounded-xl border border-line bg-white/[0.03] p-2.5 text-muted transition hover:rotate-45 hover:border-gold/40 hover:text-gold-bright"
            aria-label="Einstellungen"
          >
            <Settings size={18} />
          </button>
        </div>
      </div>
      <GlitchStrip />
    </header>
  );
}

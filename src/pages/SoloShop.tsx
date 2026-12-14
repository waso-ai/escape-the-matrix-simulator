import { motion } from 'framer-motion';
import { ArrowLeft, Play, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../components/Button';
import { CosmeticsPanel } from '../components/CosmeticsPanel';
import { LevelBadge } from '../components/LevelBadge';
import { formatClock } from '../components/TimerDisplay';
import { TokenIcon } from '../components/TokenIcon';
import { UpgradeShop } from '../components/UpgradeShop';
import { useSolo } from '../hooks/useCasino';
import { LEVEL_TIME_MS } from '../shared/levels';
import { getTeamLevel } from '../shared/team';
import { computeEffects } from '../shared/upgrades';
import { formatCoins } from '../systems/EconomySystem';

export function ShopHero({ levelIndex, tokens, effects, players = 1 }: { levelIndex: number; players?: number; tokens: React.ReactNode; effects: ReturnType<typeof computeEffects> }) {
  const level = getTeamLevel(levelIndex, players);
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="gold-border relative overflow-hidden rounded-[28px] p-5 sm:p-8">
      <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#a67cff] opacity-20 blur-3xl" />
      <div className="relative flex flex-wrap items-center justify-between gap-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-[#c7b0ff]">
            <Sparkles size={14} /> Belohnungsphase
          </div>
          <h1 className="mt-2 font-display text-4xl font-black text-gold-gradient">Upgrade-Shop</h1>
          <p className="mt-1 text-sm text-muted">Investiere deine Quest-Tokens in Fähigkeiten für den nächsten Run. Die Uhr steht still.</p>
        </div>
        {tokens}
      </div>
      <div className="relative mt-6 flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-black/30 p-4">
        <LevelBadge level={level} size={48} />
        <div className="min-w-0 flex-1">
          <div className="text-sm text-muted">Nächstes Level</div>
          <div className="font-display text-xl font-bold" style={{ color: level.theme.accent }}>
            {level.id} · {level.name}
          </div>
        </div>
        <div className="grid w-full grid-cols-3 gap-4 text-sm sm:w-auto">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-faint">Start</div>
            <div className="font-mono font-bold">{formatCoins(Math.floor(level.startCapital * (1 + effects.startBonusPct / 100)))}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-faint">Ziel</div>
            <div className="font-mono font-bold">{formatCoins(level.target)}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-faint">Zeit</div>
            <div className="font-mono font-bold">{formatClock(LEVEL_TIME_MS + effects.bonusTimeMs)}</div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export function SoloShop({ onStart, onBack }: { onStart: () => void; onBack: () => void }) {
  const solo = useSolo();
  const p = solo.getProfile();
  const [tab, setTab] = useState<'upgrades' | 'look'>('upgrades');
  const fx = computeEffects(p.upgrades, p.stock);
  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-6">
      <button onClick={onBack} className="mb-5 flex items-center gap-2 rounded-xl border border-line bg-white/[0.03] py-2 pl-2.5 pr-4 text-sm font-semibold text-muted transition hover:border-gold/40 hover:text-gold-bright">
        <ArrowLeft size={18} /> Hauptmenü
      </button>
      <ShopHero
        levelIndex={p.levelIndex}
        effects={fx}
        tokens={
          <div className="flex items-center gap-2 rounded-2xl border border-[#a67cff]/40 bg-[#a67cff]/10 px-5 py-3">
            <TokenIcon size={28} />
            <div>
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#c7b0ff]">Deine Tokens</div>
              <div className="font-mono text-3xl font-bold text-[#f3ecff]">{p.tokens}</div>
            </div>
          </div>
        }
      />
      <div role="tablist" aria-label="Shop" className="mt-5 grid grid-cols-2 gap-1 rounded-2xl border border-line bg-black/30 p-1 sm:inline-grid">
        {(['upgrades', 'look'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`h-11 rounded-xl text-sm font-semibold transition sm:px-8 ${tab === t ? 'bg-gold/15 text-gold-bright' : 'text-muted hover:text-text'}`}>
            {t === 'upgrades' ? 'Upgrades' : 'Aussehen'}
          </button>
        ))}
      </div>
      <div className="mt-5">
        {tab === 'look' ? <CosmeticsPanel /> : <UpgradeShop
          owned={p.upgrades}
          stock={p.stock}
          levelIndex={p.levelIndex}
          action={(info) => ({ label: 'Kaufen', onClick: () => solo.buy(info.key), disabled: info.cost > p.tokens })}
        />}
      </div>
      <div className="sticky bottom-4 z-30 mt-8 flex justify-center">
        <Button variant="gold" size="lg" onClick={onStart} className="shadow-[0_20px_50px_-10px_rgb(0_0_0/0.9)]">
          <Play size={18} /> Level {p.levelIndex + 1} starten
        </Button>
      </div>
    </div>
  );
}

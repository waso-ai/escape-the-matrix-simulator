import { motion } from 'framer-motion';
import { Check, Clover, Coins, Flame, Gift, Hourglass, Lock, Shield, Target, Timer, TrendingUp, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  CONSUMABLES,
  UPGRADE_LINES,
  purchaseInfo,
  type ConsumableStock,
  type OwnedUpgrades,
  type PurchaseInfo,
  type UpgradeCategory,
} from '../shared/upgrades';
import { Button } from './Button';
import { TokenIcon } from './TokenIcon';

const ICONS: Record<string, LucideIcon> = {
  timer: Timer,
  trending: TrendingUp,
  shield: Shield,
  clover: Clover,
  gift: Gift,
  target: Target,
  flame: Flame,
  hourglass: Hourglass,
  coins: Coins,
};

const CATEGORY_COLOR: Record<UpgradeCategory | 'Verbrauch', string> = {
  Zeit: '#5ee1ff',
  Wirtschaft: '#4fe39a',
  Gameplay: '#b38cff',
  Verbrauch: '#ffb347',
};

export interface ShopAction {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

interface Props {
  owned: OwnedUpgrades;
  stock: ConsumableStock;
  levelIndex: number;
  action: (info: PurchaseInfo) => ShopAction;
  header?: ReactNode;
}

function Card({ color, icon, title, children, owned }: { color: string; icon: string; title: string; children: ReactNode; owned?: boolean }) {
  const Icon = ICONS[icon] ?? Gift;
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      className="panel relative flex flex-col gap-3 overflow-hidden rounded-2xl p-4"
      style={{ boxShadow: owned ? `0 0 0 1px ${color}55, 0 0 30px -12px ${color}` : undefined }}
    >
      <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full opacity-20 blur-2xl" style={{ background: color }} />
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border" style={{ borderColor: `${color}66`, background: `${color}1a` }}>
          <Icon size={20} style={{ color }} />
        </div>
        <div className="font-semibold">{title}</div>
      </div>
      {children}
    </motion.div>
  );
}

export function UpgradeShop({ owned, stock, levelIndex, action, header }: Props) {
  const categories: UpgradeCategory[] = ['Zeit', 'Wirtschaft', 'Gameplay'];
  return (
    <div className="flex flex-col gap-6">
      {header}
      {categories.map((cat) => (
        <section key={cat}>
          <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.22em]" style={{ color: CATEGORY_COLOR[cat] }}>
            {cat}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {UPGRADE_LINES.filter((l) => l.category === cat).map((line) => {
              const have = owned[line.id] ?? 0;
              const current = have > 0 ? line.tiers[have - 1] : null;
              const next = line.tiers[have];
              const info = purchaseInfo(`line:${line.id}`, owned, stock, levelIndex)!;
              const act = action(info);
              return (
                <Card key={line.id} color={CATEGORY_COLOR[cat]} icon={line.icon} title={line.title} owned={have > 0}>
                  <div className="flex gap-1">
                    {line.tiers.map((t, i) => (
                      <span key={t.name} className="h-1.5 flex-1 rounded-full" style={{ background: i < have ? CATEGORY_COLOR[cat] : 'rgb(255 255 255 / 0.08)' }} />
                    ))}
                  </div>
                  <div className="text-sm">
                    <div className="text-muted">
                      Aktiv: <span className="text-text">{current ? `${current.name} · ${line.describe(current.value)}` : '—'}</span>
                    </div>
                    {next && (
                      <div className="mt-1 text-muted">
                        Nächste Stufe: <span className="font-semibold text-text">{next.name}</span> · {line.describe(next.value)}
                      </div>
                    )}
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                    {next ? (
                      <span className="flex items-center gap-1 font-mono font-bold text-[#e9dcff]">
                        {next.cost} <TokenIcon size={16} />
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-sm font-semibold text-win">
                        <Check size={15} /> Maximal
                      </span>
                    )}
                    {next &&
                      (info.available ? (
                        <Button size="sm" variant="gold" onClick={act.onClick} disabled={act.disabled}>
                          {act.label}
                        </Button>
                      ) : (
                        <span className="flex items-center gap-1 text-xs text-faint">
                          <Lock size={12} /> {info.reason}
                        </span>
                      ))}
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      ))}
      <section>
        <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.22em]" style={{ color: CATEGORY_COLOR.Verbrauch }}>
          Verbrauchsgegenstände · nur nächster Versuch
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {CONSUMABLES.map((c) => {
            const info = purchaseInfo(`item:${c.id}`, owned, stock, levelIndex)!;
            const act = action(info);
            const inStock = (stock[c.id] ?? 0) > 0;
            return (
              <Card key={c.id} color={CATEGORY_COLOR.Verbrauch} icon={c.icon} title={c.name} owned={inStock}>
                <p className="text-sm text-muted">{c.describe}</p>
                <div className="mt-auto flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 font-mono font-bold text-[#e9dcff]">
                    {c.cost} <TokenIcon size={16} />
                  </span>
                  {inStock ? (
                    <span className="flex items-center gap-1 text-sm font-semibold text-win">
                      <Check size={15} /> Im Inventar
                    </span>
                  ) : info.available ? (
                    <Button size="sm" variant="gold" onClick={act.onClick} disabled={act.disabled}>
                      {act.label}
                    </Button>
                  ) : (
                    <span className="flex items-center gap-1 text-xs text-faint">
                      <Lock size={12} /> {info.reason}
                    </span>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}

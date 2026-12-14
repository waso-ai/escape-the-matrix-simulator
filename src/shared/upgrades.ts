/**
 * Upgrade shop definitions — shared by client and server.
 * Permanent upgrades come in tiers (buy I before II). Consumables last for one level attempt.
 */
export type UpgradeLineId = 'time' | 'start' | 'cashback' | 'lucky' | 'bonus' | 'hunter' | 'streak';
export type ConsumableId = 'timeCapsule' | 'capitalBoost';
export type UpgradeCategory = 'Zeit' | 'Wirtschaft' | 'Gameplay';

export interface UpgradeTier {
  name: string;
  cost: number;
  /** Effect value of this tier (meaning depends on the line). */
  value: number;
  /** 0-based level index from which this tier can be bought. */
  unlockLevel: number;
}

export interface UpgradeLine {
  id: UpgradeLineId;
  icon: string;
  category: UpgradeCategory;
  title: string;
  describe: (value: number) => string;
  tiers: UpgradeTier[];
}

export interface Consumable {
  id: ConsumableId;
  icon: string;
  name: string;
  cost: number;
  unlockLevel: number;
  value: number;
  describe: string;
}

export const UPGRADE_LINES: UpgradeLine[] = [
  {
    id: 'time',
    icon: 'timer',
    category: 'Zeit',
    title: 'Zeitverlängerung',
    describe: (v) => `+${v} Sekunden in jedem Level`,
    tiers: [
      { name: 'Time Extension I', cost: 5, value: 15, unlockLevel: 0 },
      { name: 'Time Extension II', cost: 12, value: 30, unlockLevel: 1 },
      { name: 'Time Master', cost: 22, value: 45, unlockLevel: 3 },
    ],
  },
  {
    id: 'start',
    icon: 'trending',
    category: 'Wirtschaft',
    title: 'Besserer Start',
    describe: (v) => `+${v} % Startkapital`,
    tiers: [
      { name: 'Better Start I', cost: 5, value: 10, unlockLevel: 0 },
      { name: 'Better Start II', cost: 15, value: 20, unlockLevel: 2 },
      { name: 'Better Start III', cost: 28, value: 30, unlockLevel: 4 },
    ],
  },
  {
    id: 'cashback',
    icon: 'shield',
    category: 'Wirtschaft',
    title: 'Cashback',
    describe: (v) => `${v} % jedes Rundenverlusts zurück`,
    tiers: [
      { name: 'Cashback I', cost: 8, value: 5, unlockLevel: 0 },
      { name: 'Cashback II', cost: 18, value: 10, unlockLevel: 2 },
    ],
  },
  {
    id: 'lucky',
    icon: 'clover',
    category: 'Wirtschaft',
    title: 'Lucky Start',
    describe: (v) => `Zufälliger Bonus von ${Math.round(v / 3)}–${v} % Startkapital`,
    tiers: [
      { name: 'Lucky Start I', cost: 6, value: 9, unlockLevel: 1 },
      { name: 'Lucky Start II', cost: 14, value: 15, unlockLevel: 3 },
    ],
  },
  {
    id: 'bonus',
    icon: 'gift',
    category: 'Gameplay',
    title: 'Bonus Reward',
    describe: (v) => `+${v} Tokens für jeden Levelabschluss`,
    tiers: [
      { name: 'Bonus Reward I', cost: 6, value: 2, unlockLevel: 1 },
      { name: 'Bonus Reward II', cost: 15, value: 5, unlockLevel: 3 },
    ],
  },
  {
    id: 'hunter',
    icon: 'target',
    category: 'Gameplay',
    title: 'Quest Hunter',
    describe: (v) => `+${v} % Tokens aus allen Quests`,
    tiers: [
      { name: 'Quest Hunter I', cost: 10, value: 25, unlockLevel: 2 },
      { name: 'Quest Hunter II', cost: 24, value: 50, unlockLevel: 4 },
    ],
  },
  {
    id: 'streak',
    icon: 'flame',
    category: 'Gameplay',
    title: 'Lucky Streak',
    describe: (v) => `Nach je 3 Gewinnrunden in Folge: +${v} % Startkapital`,
    tiers: [
      { name: 'Lucky Streak I', cost: 10, value: 5, unlockLevel: 1 },
      { name: 'Lucky Streak II', cost: 20, value: 10, unlockLevel: 4 },
    ],
  },
];

export const CONSUMABLES: Consumable[] = [
  { id: 'timeCapsule', icon: 'hourglass', name: 'Zeitkapsel', cost: 4, unlockLevel: 0, value: 60, describe: '+60 Sekunden – nur für den nächsten Versuch' },
  { id: 'capitalBoost', icon: 'coins', name: 'Kapital-Boost', cost: 6, unlockLevel: 1, value: 25, describe: '+25 % Startkapital – nur für den nächsten Versuch' },
];

export const LINE_BY_ID = Object.fromEntries(UPGRADE_LINES.map((l) => [l.id, l])) as Record<UpgradeLineId, UpgradeLine>;
export const CONSUMABLE_BY_ID = Object.fromEntries(CONSUMABLES.map((c) => [c.id, c])) as Record<ConsumableId, Consumable>;

/** Owned tier count per line (0 = nothing bought). */
export type OwnedUpgrades = Partial<Record<UpgradeLineId, number>>;
/** Consumables bought and waiting for the next level attempt. */
export type ConsumableStock = Partial<Record<ConsumableId, number>>;

export interface Effects {
  bonusTimeMs: number;
  startBonusPct: number;
  cashbackPct: number;
  luckyMaxPct: number;
  levelBonusTokens: number;
  questTokenPct: number;
  streakBonusPct: number;
}

function tierValue(owned: OwnedUpgrades, id: UpgradeLineId): number {
  const n = owned[id] ?? 0;
  return n > 0 ? LINE_BY_ID[id].tiers[n - 1].value : 0;
}

export function computeEffects(owned: OwnedUpgrades, consumables: ConsumableStock = {}): Effects {
  return {
    bonusTimeMs: (tierValue(owned, 'time') + ((consumables.timeCapsule ?? 0) > 0 ? CONSUMABLE_BY_ID.timeCapsule.value : 0)) * 1000,
    startBonusPct: tierValue(owned, 'start') + ((consumables.capitalBoost ?? 0) > 0 ? CONSUMABLE_BY_ID.capitalBoost.value : 0),
    cashbackPct: tierValue(owned, 'cashback'),
    luckyMaxPct: tierValue(owned, 'lucky'),
    levelBonusTokens: tierValue(owned, 'bonus'),
    questTokenPct: tierValue(owned, 'hunter'),
    streakBonusPct: tierValue(owned, 'streak'),
  };
}

/** Use up one of each stocked consumable (called when a level attempt starts). */
export function consumeStock(stock: ConsumableStock): ConsumableStock {
  const next: ConsumableStock = {};
  for (const [k, v] of Object.entries(stock) as [ConsumableId, number][]) if (v > 1) next[k] = v - 1;
  return next;
}

export type PurchaseKey = `line:${UpgradeLineId}` | `item:${ConsumableId}`;

export interface PurchaseInfo {
  key: PurchaseKey;
  name: string;
  cost: number;
  available: boolean;
  reason?: string;
}

/** What buying `key` would cost right now, and whether it is allowed. */
export function purchaseInfo(key: string, owned: OwnedUpgrades, stock: ConsumableStock, levelIndex: number): PurchaseInfo | null {
  const [kind, id] = key.split(':');
  if (kind === 'line' && Object.hasOwn(LINE_BY_ID, id)) {
    const line = LINE_BY_ID[id as UpgradeLineId];
    const have = owned[line.id] ?? 0;
    const tier = line.tiers[have];
    if (!tier) return { key: key as PurchaseKey, name: line.title, cost: 0, available: false, reason: 'Maximal ausgebaut' };
    if (tier.unlockLevel > levelIndex)
      return { key: key as PurchaseKey, name: tier.name, cost: tier.cost, available: false, reason: `Ab Level ${tier.unlockLevel + 1}` };
    return { key: key as PurchaseKey, name: tier.name, cost: tier.cost, available: true };
  }
  if (kind === 'item' && Object.hasOwn(CONSUMABLE_BY_ID, id)) {
    const c = CONSUMABLE_BY_ID[id as ConsumableId];
    if (c.unlockLevel > levelIndex) return { key: key as PurchaseKey, name: c.name, cost: c.cost, available: false, reason: `Ab Level ${c.unlockLevel + 1}` };
    if ((stock[c.id] ?? 0) >= 1) return { key: key as PurchaseKey, name: c.name, cost: c.cost, available: false, reason: 'Schon im Inventar' };
    return { key: key as PurchaseKey, name: c.name, cost: c.cost, available: true };
  }
  return null;
}

export function applyPurchase(key: PurchaseKey, owned: OwnedUpgrades, stock: ConsumableStock): { owned: OwnedUpgrades; stock: ConsumableStock } {
  const [kind, id] = key.split(':');
  if (kind === 'line') return { owned: { ...owned, [id]: (owned[id as UpgradeLineId] ?? 0) + 1 }, stock };
  return { owned, stock: { ...stock, [id]: (stock[id as ConsumableId] ?? 0) + 1 } };
}

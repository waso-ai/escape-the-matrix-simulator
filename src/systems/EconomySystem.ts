/**
 * Pure economy rules. All amounts are whole coins; the balance can never go negative.
 */

export type BetCheck = { ok: true } | { ok: false; reason: string };

export function validateBet(amount: number, balance: number, minBet: number): BetCheck {
  if (!Number.isFinite(amount) || !Number.isInteger(amount)) return { ok: false, reason: 'Ungültiger Einsatz' };
  if (amount <= 0) return { ok: false, reason: 'Einsatz muss größer als 0 sein' };
  if (amount < minBet) return { ok: false, reason: `Mindesteinsatz: ${formatCoins(minBet)}` };
  if (amount > balance) return { ok: false, reason: 'Nicht genug Coins' };
  return { ok: true };
}

/** Clamp a requested stake into the legal range for the current balance. */
export function clampBet(amount: number, balance: number, minBet: number): number {
  const whole = Math.floor(Number.isFinite(amount) ? amount : 0);
  if (balance < minBet) return 0;
  return Math.min(Math.max(whole, minBet), balance);
}

export function debit(balance: number, amount: number): number {
  if (amount > balance) throw new Error('debit exceeds balance');
  return balance - amount;
}

export function credit(balance: number, amount: number): number {
  return balance + Math.max(0, Math.floor(amount));
}

const formatter = new Intl.NumberFormat('de-AT', { maximumFractionDigits: 0 });

export function formatCoins(value: number): string {
  return formatter.format(Math.floor(value));
}

export function formatCompact(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value % 1_000_000 === 0 ? 0 : 1).replace('.', ',')} Mio`;
  if (value >= 10_000) return `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1).replace('.', ',')}k`;
  return formatCoins(value);
}

/**
 * Storage for the daily leaderboard. The server only knows the `DailyStore` interface, so a
 * database can replace the in-memory version later without touching anything else:
 * implement the four methods and create the store in `createStore()`.
 */
import { compareEntries, type DailyEntry } from '../src/shared/daily.ts';

export interface DailyStore {
  /** Reserve the one scored attempt of this name for the day. False if it was already used. */
  claim(date: string, name: string): Promise<boolean>;
  save(date: string, entry: DailyEntry): Promise<void>;
  top(date: string, limit: number): Promise<{ entries: DailyEntry[]; total: number }>;
  /** Has this name used its attempt, and where does it stand? */
  find(date: string, name: string): Promise<{ used: boolean; own: { rank: number; entry: DailyEntry } | null }>;
}

const keyOf = (name: string) => name.trim().toLowerCase();
/** Nobody can fill up the memory with invented names. */
const MAX_NAMES_PER_DAY = 20_000;

/** Keeps the last days in memory. Everything is gone after a restart of the server. */
export class MemoryStore implements DailyStore {
  private days = new Map<string, { claimed: Set<string>; entries: DailyEntry[] }>();

  private day(date: string) {
    let d = this.days.get(date);
    if (!d) {
      d = { claimed: new Set(), entries: [] };
      this.days.set(date, d);
      const dates = [...this.days.keys()].sort();
      while (dates.length > 3) this.days.delete(dates.shift()!);
    }
    return d;
  }

  async claim(date: string, name: string) {
    const d = this.day(date);
    if (d.claimed.has(keyOf(name)) || d.claimed.size >= MAX_NAMES_PER_DAY) return false;
    d.claimed.add(keyOf(name));
    return true;
  }

  async save(date: string, entry: DailyEntry) {
    const d = this.day(date);
    if (d.entries.some((e) => keyOf(e.name) === keyOf(entry.name))) return;
    const at = d.entries.findIndex((e) => compareEntries(entry, e) < 0);
    d.entries.splice(at < 0 ? d.entries.length : at, 0, entry);
  }

  async top(date: string, limit: number) {
    const { entries } = this.day(date);
    return { entries: entries.slice(0, limit), total: entries.length };
  }

  async find(date: string, name: string) {
    const d = this.day(date);
    const i = d.entries.findIndex((e) => keyOf(e.name) === keyOf(name));
    return { used: d.claimed.has(keyOf(name)), own: i < 0 ? null : { rank: i + 1, entry: d.entries[i] } };
  }
}

export function createStore(): DailyStore {
  return new MemoryStore();
}

/**
 * Everything that depends on the number of players in a co-op room. Shared by server and client.
 */
import { getLevel, type LevelDefinition } from './levels.ts';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;

/**
 * Level values for a team. One and two players play the normal numbers. Every further player
 * brings their share of start capital; the target grows a little faster, because more people
 * can play more rounds in the same five minutes.
 *
 *   players   start   target
 *     1–2      ×1      ×1
 *      3       ×1.5    ×1.65
 *      4       ×2      ×2.4
 */
export function teamFactors(players: number): { start: number; target: number } {
  const n = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, Math.floor(players)));
  const start = n / 2;
  return { start, target: start * (1 + 0.1 * (n - 2)) };
}

const round5 = (x: number) => Math.round(x / 5) * 5;

export function getTeamLevel(index: number, players: number): LevelDefinition {
  const level = getLevel(index);
  if (players <= MIN_PLAYERS) return level;
  const f = teamFactors(players);
  return { ...level, startCapital: round5(level.startCapital * f.start), target: round5(level.target * f.target) };
}

/** Yes votes a shop purchase needs: more than half of the players who are there. */
export function votesNeeded(players: number): number {
  return Math.floor(players / 2) + 1;
}

/**
 * Split a price as evenly as possible. Whoever has too few tokens (joined later) gives what
 * they have, the others cover the rest. Null if the team can't afford it together.
 */
export function splitCost(cost: number, tokens: number[]): number[] | null {
  if (tokens.reduce((a, b) => a + b, 0) < cost) return null;
  const shares = tokens.map(() => 0);
  let left = cost;
  while (left > 0) {
    const open = tokens.map((_, i) => i).filter((i) => shares[i] < tokens[i]);
    const each = Math.max(1, Math.floor(left / open.length));
    for (const i of open) {
      const part = Math.min(each, tokens[i] - shares[i], left);
      shares[i] += part;
      left -= part;
    }
  }
  return shares;
}

// ---------------------------------------------------------------- quick chat
export const EMOTES = {
  nice: 'Nice!',
  help: 'Hilfe!',
  roulette: 'Ich geh zum Roulette',
  time: 'Zeit wird knapp!',
  allin: 'Alles rein!',
  careful: 'Vorsichtig spielen!',
  almost: 'Fast geschafft!',
  thanks: 'Danke!',
} as const;
export type EmoteId = keyof typeof EMOTES;

export const isEmote = (v: unknown): v is EmoteId => typeof v === 'string' && Object.hasOwn(EMOTES, v);

/** At most `EMOTE_LIMIT.count` messages within `windowMs`, and a short pause between two. */
export const EMOTE_LIMIT = { count: 5, windowMs: 15_000, pauseMs: 1_000 };

/** Returns the new history if sending is allowed now, otherwise null. */
export function allowEmote(history: number[], now: number): number[] | null {
  const recent = history.filter((t) => now - t < EMOTE_LIMIT.windowMs);
  if (recent.length >= EMOTE_LIMIT.count || (recent.length > 0 && now - recent[recent.length - 1] < EMOTE_LIMIT.pauseMs)) return null;
  return [...recent, now];
}

// ---------------------------------------------------------------- invite links
export const INVITE_PARAM = 'raum';
export const inviteLink = (origin: string, code: string) => `${origin}/?${INVITE_PARAM}=${code}`;

/** Room code from the address bar, or null. */
export function inviteCode(search: string): string | null {
  const code = (new URLSearchParams(search).get(INVITE_PARAM) ?? '').trim().toUpperCase();
  return /^[A-Z0-9]{5}$/.test(code) ? code : null;
}

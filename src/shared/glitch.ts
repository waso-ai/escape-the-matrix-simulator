/**
 * Glitch events: for a few seconds the simulation breaks its own rules.
 * Pure and shared — the solo store and the server run exactly this code.
 *
 * All numbers are in GLITCH_CONFIG. `node scripts/verify-math.ts` checks that the
 * events don't lift the average return to player above 100 %.
 */
import { GAME_BY_ID, type GameId } from './games.ts';
import { weightedIndex, type Rng } from './rng.ts';

export type GlitchKind = 'doubleWin' | 'freeze' | 'table' | 'refund' | 'halfWin';

export interface ActiveGlitch {
  id: number;
  kind: GlitchKind;
  /** Only for 'table': the game that pays better. */
  game?: GameId;
  /** On the play clock (real time inside the level, see RunState.playMs). */
  startsAt: number;
  endsAt: number;
}

interface GlitchDef {
  /** Relative probability. All weights together are 100. */
  weight: number;
  durationMs: number;
  good: boolean;
  title: string;
  text: (game?: string) => string;
}

export const GLITCH_CONFIG = {
  /** First event after the level starts, then start-to-start distance. */
  firstMs: [45_000, 75_000],
  gapMs: [60_000, 90_000],
  /** The glitch is announced this long before it takes effect. */
  leadMs: 2_500,
  /** 'table': extra share of the profit. */
  tableBonus: 0.3,
  /** Limits per round, as a share of the level's start capital (so nobody just goes all-in). */
  maxBonusShare: 1,
  maxRefundShare: 0.25,
} as const;

export const GLITCHES: Record<GlitchKind, GlitchDef> = {
  doubleWin: { weight: 7, durationMs: 30_000, good: true, title: 'Doppelte Gewinne', text: () => 'Jeder Gewinn zählt doppelt.' },
  freeze: { weight: 25, durationMs: 20_000, good: true, title: 'Zeit eingefroren', text: () => 'Die Uhr steht still.' },
  table: { weight: 24, durationMs: 30_000, good: true, title: 'Tisch defekt', text: (g) => `${g} zahlt 30 % mehr Gewinn.` },
  refund: { weight: 12, durationMs: 30_000, good: true, title: 'Sicherung aktiv', text: () => 'Dein nächster Verlust wird erstattet.' },
  halfWin: { weight: 32, durationMs: 15_000, good: false, title: 'Störung', text: () => 'Gewinne zählen nur halb.' },
};

export const GLITCH_KINDS = Object.keys(GLITCHES) as GlitchKind[];

export function glitchText(g: Pick<ActiveGlitch, 'kind' | 'game'>): string {
  return GLITCHES[g.kind].text(g.game && GAME_BY_ID[g.game].name);
}

const between = ([a, b]: readonly [number, number], rng: Rng) => a + rng.int(b - a + 1);
export const firstGlitchAt = (rng: Rng) => between(GLITCH_CONFIG.firstMs, rng);

export function drawGlitch(id: number, announcedAt: number, games: GameId[], rng: Rng): ActiveGlitch {
  const kind = GLITCH_KINDS[weightedIndex(GLITCH_KINDS.map((k) => GLITCHES[k].weight), rng)];
  const startsAt = announcedAt + GLITCH_CONFIG.leadMs;
  return {
    id,
    kind,
    ...(kind === 'table' ? { game: games[rng.int(games.length)] } : {}),
    startsAt,
    endsAt: startsAt + GLITCHES[kind].durationMs,
  };
}

/** What the run engine has to remember about the glitch clock. */
export interface GlitchClock {
  /** Real time played in this level. Runs on while the level clock is frozen. */
  playMs: number;
  elapsedMs: number;
  glitch: ActiveGlitch | null;
  /** Null: no events in this run. */
  nextGlitchAt: number | null;
  glitchCount: number;
}

const frozenBetween = (g: ActiveGlitch | null, from: number, to: number) =>
  g?.kind === 'freeze' ? Math.max(0, Math.min(to, g.endsAt) - Math.max(from, g.startsAt)) : 0;

/** Move the play clock forward: starts and ends events, and stops the level clock during a freeze. */
export function advanceClock(c: GlitchClock, toMs: number, games: GameId[], rng: Rng): GlitchClock {
  const to = Math.max(c.playMs, toMs);
  let { glitch, nextGlitchAt, glitchCount } = c;
  let frozen = 0;
  for (;;) {
    if (glitch && to >= glitch.endsAt) {
      frozen += frozenBetween(glitch, c.playMs, to);
      glitch = null;
    } else if (!glitch && nextGlitchAt !== null && to >= nextGlitchAt) {
      glitch = drawGlitch(++glitchCount, nextGlitchAt, games, rng);
      nextGlitchAt += between(GLITCH_CONFIG.gapMs, rng);
    } else break;
  }
  frozen += frozenBetween(glitch, c.playMs, to);
  return { playMs: to, elapsedMs: c.elapsedMs + (to - c.playMs) - frozen, glitch, nextGlitchAt, glitchCount };
}

/** Level time after `dt` more ms, without starting new events (for showing the clock between server updates). */
export function projectElapsed(c: Pick<GlitchClock, 'playMs' | 'elapsedMs' | 'glitch'>, dt: number): number {
  return c.elapsedMs + dt - frozenBetween(c.glitch, c.playMs, c.playMs + dt);
}

export function isActive(g: ActiveGlitch | null | undefined, playMs: number): g is ActiveGlitch {
  return !!g && playMs >= g.startsAt && playMs < g.endsAt;
}

/** Extra coins (or the missing half) for a round that was started during `g`. */
export function glitchBonus(g: ActiveGlitch, game: GameId, wager: number, returned: number, baseCapital: number): number {
  const profit = returned - wager;
  const cap = Math.floor(baseCapital * GLITCH_CONFIG.maxBonusShare);
  if (g.kind === 'refund') return profit < 0 ? Math.min(-profit, Math.floor(baseCapital * GLITCH_CONFIG.maxRefundShare)) : 0;
  if (profit <= 0) return 0;
  if (g.kind === 'doubleWin') return Math.min(profit, cap);
  if (g.kind === 'table') return g.game === game ? Math.min(Math.floor(profit * GLITCH_CONFIG.tableBonus), cap) : 0;
  if (g.kind === 'halfWin') return -Math.floor(profit / 2);
  return 0;
}

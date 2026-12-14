/**
 * Looks without any effect on the game: skins (figure and hands), table designs, titles.
 * Every item is free, costs tokens, or belongs to an achievement (see achievements.ts).
 * The server knows this list as well and only passes on ids that exist.
 */
export interface Skin {
  id: string;
  name: string;
  /** Body of the figure; null = the player's own colour. */
  body: string | null;
  /** Glow of the body (0 = matte). */
  glow: number;
  metal: number;
  opacity: number;
  visor: string;
  /** First-person hands. */
  hand: string;
  sleeve: string;
  cuff: string;
  cost?: number;
}

export const SKINS: Skin[] = [
  { id: 'classic', name: 'Smoking', body: null, glow: 0.35, metal: 0, opacity: 0.85, visor: '#0b0a0f', hand: '#e4b392', sleeve: '#141118', cuff: '#d9ad52' },
  { id: 'coat', name: 'Schwarzer Mantel', body: '#15161c', glow: 0.05, metal: 0.3, opacity: 1, visor: '#3dff8b', hand: '#d8a583', sleeve: '#0a0a0d', cuff: '#2c2d35', cost: 25 },
  { id: 'neon', name: 'Neon', body: '#ff4fd8', glow: 0.9, metal: 0, opacity: 0.9, visor: '#5ee1ff', hand: '#8fe9ff', sleeve: '#3a0f52', cuff: '#ff4fd8', cost: 40 },
  { id: 'chrome', name: 'Chrom', body: '#c9d2dd', glow: 0.08, metal: 0.95, opacity: 1, visor: '#ff4d5e', hand: '#b9c3cf', sleeve: '#5c6672', cuff: '#eef3f8', cost: 60 },
  { id: 'gold', name: 'Vergoldet', body: '#e9b949', glow: 0.25, metal: 0.9, opacity: 1, visor: '#3a2408', hand: '#e9c46a', sleeve: '#6d4c14', cuff: '#fff1c4' },
  { id: 'ghost', name: 'Geist', body: '#dfe9ff', glow: 0.6, metal: 0, opacity: 0.45, visor: '#7f9bff', hand: '#dfe6f5', sleeve: '#aab6d6', cuff: '#ffffff' },
  { id: 'code', name: 'Code-Gestalt', body: '#0d3d20', glow: 0.5, metal: 0.1, opacity: 0.9, visor: '#b8ffd2', hand: '#37d67a', sleeve: '#04160b', cuff: '#3dff8b' },
  { id: 'redpill', name: 'Rote Pille', body: '#ff3448', glow: 0.55, metal: 0.2, opacity: 1, visor: '#ffffff', hand: '#ff8f9a', sleeve: '#4a0710', cuff: '#ff4d5e' },
];

export interface TableDesign {
  id: string;
  name: string;
  /** Felt colour; null = every table keeps its own. */
  felt: string | null;
  code?: boolean;
  cost?: number;
}

export const TABLE_DESIGNS: TableDesign[] = [
  { id: 'classic', name: 'Klassisch', felt: null },
  { id: 'midnight', name: 'Mitternacht', felt: '#17316b', cost: 15 },
  { id: 'crimson', name: 'Purpur', felt: '#6b1430', cost: 15 },
  { id: 'violet', name: 'Violett', felt: '#3f2274', cost: 25 },
  { id: 'onyx', name: 'Onyx', felt: '#1b1a22' },
  { id: 'matrix', name: 'Matrix', felt: '#04200f', code: true },
];

export interface Title {
  id: string;
  name: string;
  cost?: number;
}

export const TITLES: Title[] = [
  { id: 'none', name: 'Kein Titel' },
  { id: 'guest', name: 'Stammgast', cost: 10 },
  { id: 'roller', name: 'High Roller', cost: 20 },
  { id: 'doubter', name: 'Zweifler' },
  { id: 'cards', name: 'Kartenzähler' },
  { id: 'pilot', name: 'Raketenpilot' },
  { id: 'allin', name: 'Alles oder nichts' },
  { id: 'hunter', name: 'Glitch-Jäger' },
  { id: 'team', name: 'Teamplayer' },
  { id: 'daily', name: 'Tagesbester' },
  { id: 'legend', name: 'Legende' },
  { id: 'one', name: 'Der Auserwählte' },
];

export type CosmeticKind = 'skin' | 'table' | 'title';

/** What somebody wears. Skin and title are visible to the partners. */
export interface Look {
  skin: string;
  table: string;
  title: string;
}

export const DEFAULT_LOOK: Look = { skin: 'classic', table: 'classic', title: 'none' };
export const CATALOG: Record<CosmeticKind, { id: string; name: string; cost?: number }[]> = { skin: SKINS, table: TABLE_DESIGNS, title: TITLES };

const byId = <T extends { id: string }>(list: T[], id: unknown): T => list.find((x) => x.id === id) ?? list[0];
export const getSkin = (id: unknown) => byId(SKINS, id);
export const getTableDesign = (id: unknown) => byId(TABLE_DESIGNS, id);
/** Text under the player name, empty without a title. */
export const titleText = (id: unknown) => (id === 'none' ? '' : byId(TITLES, id).id === 'none' ? '' : byId(TITLES, id).name);

/** Unknown ids (newer or manipulated page) become the default look. */
export function cleanLook(raw: unknown): Look {
  const l = (raw && typeof raw === 'object' ? raw : {}) as Partial<Look>;
  return { skin: getSkin(l.skin).id, table: getTableDesign(l.table).id, title: byId(TITLES, l.title).id };
}

/** Key of an item in the profile, e.g. "skin:gold". */
export const cosmeticKey = (kind: CosmeticKind, id: string) => `${kind}:${id}`;

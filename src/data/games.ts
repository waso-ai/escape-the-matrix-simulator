import type { ComponentType } from 'react';
import { BlackjackArt, CoinflipArt, CrashArt, DiceArt, HiloArt, MinesArt, PlinkoArt, RouletteArt, SlotsArt, WheelArt } from '../components/GameArt';
import BlackjackGame from '../games/blackjack/BlackjackGame';
import CoinflipGame from '../games/coinflip/CoinflipGame';
import CrashGame from '../games/crash/CrashGame';
import WheelGame from '../games/wheel/WheelGame';
import DiceGame from '../games/dice/DiceGame';
import HiloGame from '../games/hilo/HiloGame';
import MinesGame from '../games/mines/MinesGame';
import PlinkoGame from '../games/plinko/PlinkoGame';
import RouletteGame from '../games/roulette/RouletteGame';
import SlotsGame from '../games/slots/SlotsGame';
import { GAME_META, type GameId, type GameMeta } from '../shared/games';

/**
 * Client-side game registry (UI component + artwork per game).
 * Names, unlock levels and limits live in src/shared/games.ts.
 * To add a game: add its meta there, then map its component + art here.
 */
export interface GameDefinition extends GameMeta {
  Art: ComponentType;
  Component: ComponentType;
}

const UI: Record<GameId, { Art: ComponentType; Component: ComponentType }> = {
  coinflip: { Art: CoinflipArt, Component: CoinflipGame },
  slots: { Art: SlotsArt, Component: SlotsGame },
  roulette: { Art: RouletteArt, Component: RouletteGame },
  wheel: { Art: WheelArt, Component: WheelGame },
  blackjack: { Art: BlackjackArt, Component: BlackjackGame },
  hilo: { Art: HiloArt, Component: HiloGame },
  dice: { Art: DiceArt, Component: DiceGame },
  crash: { Art: CrashArt, Component: CrashGame },
  plinko: { Art: PlinkoArt, Component: PlinkoGame },
  mines: { Art: MinesArt, Component: MinesGame },
};

export const GAMES: GameDefinition[] = GAME_META.map((m) => ({ ...m, ...UI[m.id] }));

export function getGame(id: string) {
  return GAMES.find((g) => g.id === id);
}

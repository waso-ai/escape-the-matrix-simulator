import { ArrowLeft, LogOut, Pause } from 'lucide-react';
import { Suspense, lazy, useState, useSyncExternalStore } from 'react';

// three.js is large — load the 3D casino only when the floor is opened.
const Casino3D = lazy(() => import('../world3d/Casino3D').then((m) => ({ default: m.Casino3D })));
import { ActivityFeed } from '../components/ActivityFeed';
import { LevelHud } from '../components/LevelHud';
import { PlayersPanel } from '../components/PlayersPanel';
import { useCasino } from '../hooks/useCasino';
import { remoteSession, savedPlayerName } from '../session/RemoteSession';
import type { GameId } from '../shared/games';
import { CasinoWorld, type OtherAvatar } from '../world/CasinoWorld';

interface Props {
  onOpenGame: (id: GameId) => void;
  onLeave: () => void;
  newGames?: GameId[];
}

export const PLAYER_COLORS = ['#e9c46a', '#5ee1ff'];
const VIEW_KEY = 'escape-matrix:floor-view';

/** The level hub: timer, goal and the walkable casino floor (with the partner's avatar in co-op). */
export function CasinoFloor({ onOpenGame, onLeave, newGames = [] }: Props) {
  const { view } = useCasino();
  const coop = view.mode === 'multi';
  // Partner positions arrive on a separate, lightweight channel.
  useSyncExternalStore(remoteSession.subscribePos, remoteSession.getPosVersion);
  const [mode, setModeState] = useState<'3d' | '2d'>(() => {
    try {
      return localStorage.getItem(VIEW_KEY) === '2d' ? '2d' : '3d';
    } catch {
      return '3d';
    }
  });
  const setMode = (m: '3d' | '2d') => {
    setModeState(m);
    try {
      localStorage.setItem(VIEW_KEY, m);
    } catch {
      /* ignore */
    }
  };

  const meIndex = Math.max(0, view.players.findIndex((p) => p.id === view.me));
  const me = view.players[meIndex];
  const others: OtherAvatar[] = coop
    ? view.players
        .map((p, i) => ({ p, i }))
        .filter(({ p }) => p.id !== view.me && p.connected)
        .map(({ p, i }) => {
          const pos = remoteSession.getPosition(p.id) ?? { x: 800, y: 920 };
          return { id: p.id, name: p.name, color: PLAYER_COLORS[i % 2], x: pos.x, y: pos.y, game: p.game };
        })
    : [];

  const worldProps = {
    highestLevelIndex: view.highestLevelIndex,
    newGames,
    others,
    onEnter: onOpenGame,
    onMove: coop ? (x: number, y: number) => remoteSession.sendPos(x, y) : undefined,
  };
  const world2d = (
    <CasinoWorld {...worldProps} playerName={coop ? me?.name ?? 'Du' : savedPlayerName() || 'Du'} playerColor={PLAYER_COLORS[coop ? meIndex % 2 : 0]} />
  );

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <button
          onClick={onLeave}
          className="group flex items-center gap-2 rounded-xl border border-line bg-white/[0.03] py-2 pl-2.5 pr-4 text-sm font-semibold text-muted transition hover:border-gold/40 hover:text-gold-bright"
        >
          {coop ? <LogOut size={17} /> : <ArrowLeft size={18} />}
          {coop ? 'Raum verlassen' : 'Hauptmenü'}
          {!coop && (
            <span className="ml-1 flex items-center gap-1 text-xs font-normal text-faint">
              <Pause size={12} /> pausiert die Zeit
            </span>
          )}
        </button>
      </div>
      <LevelHud />
      <div className="mt-6 grid gap-6 2xl:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <div className="mb-2 flex justify-end">
            <div className="flex rounded-xl border border-line bg-black/30 p-0.5 text-xs font-semibold">
              {(['3d', '2d'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`rounded-lg px-3 py-1.5 transition ${mode === m ? 'bg-gold/20 text-gold-bright' : 'text-muted hover:text-text'}`}
                >
                  {m === '3d' ? '3D · Ego-Perspektive' : '2D · Karte'}
                </button>
              ))}
            </div>
          </div>
          {mode === '3d' ? (
            <Suspense
              fallback={
                <div className="flex aspect-video w-full items-center justify-center rounded-[28px] border border-gold/25 bg-black text-sm text-muted">3D-Casino wird geladen …</div>
              }
            >
              <Casino3D {...worldProps} fallback={world2d} />
            </Suspense>
          ) : (
            world2d
          )}
        </div>
        <div className="flex flex-col gap-4">
          {coop && <PlayersPanel />}
          <ActivityFeed items={view.feed} title={coop ? 'Gemeinsame Aktivität' : 'Deine Aktivität'} max={8} />
        </div>
      </div>
    </div>
  );
}

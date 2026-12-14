import { ArrowLeft, LogOut, Pause } from 'lucide-react';
import { Suspense, lazy, useState, useSyncExternalStore } from 'react';

// three.js is large — load the 3D casino only when the floor is opened.
const Casino3D = lazy(() => import('../world3d/Casino3D').then((m) => ({ default: m.Casino3D })));
import { CasinoLoading, LoadGuard } from '../components/CasinoLoading';
import { isTouchDevice } from '../hooks/useMedia';
import { ActivityFeed } from '../components/ActivityFeed';
import { LevelHud } from '../components/LevelHud';
import { useBubbles } from '../components/Emotes';
import { PlayersPanel, playerColor } from '../components/PlayersPanel';
import { useCasino } from '../hooks/useCasino';
import { remoteSession, savedPlayerName } from '../session/RemoteSession';
import type { GameId } from '../shared/games';
import { CasinoWorld, type OtherAvatar } from '../world/CasinoWorld';

interface Props {
  onOpenGame: (id: GameId) => void;
  onLeave: () => void;
  newGames?: GameId[];
}

const VIEW_KEY = 'escape-matrix:floor-view';

/** The level hub: timer, goal and the walkable casino floor (with the partner's avatar in co-op). */
export function CasinoFloor({ onOpenGame, onLeave, newGames = [] }: Props) {
  const { view } = useCasino();
  const coop = view.mode === 'multi' && !view.daily;
  // Partner positions arrive on a separate, lightweight channel.
  useSyncExternalStore(remoteSession.subscribePos, remoteSession.getPosVersion);
  const bubbles = useBubbles();
  const [mode, setModeState] = useState<'3d' | '2d'>(() => {
    try {
      const stored = localStorage.getItem(VIEW_KEY);
      if (stored === '2d' || stored === '3d') return stored;
      return isTouchDevice() ? '2d' : '3d'; // the map is easier to use with a finger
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
          return { id: p.id, name: p.name, color: playerColor(i), x: pos.x, y: pos.y, game: p.game, emote: bubbles[p.id], skin: p.skin, title: p.title };
        })
    : [];

  const worldProps = {
    levelIndex: view.level.index,
    highestLevelIndex: view.highestLevelIndex,
    newGames,
    others,
    onEnter: onOpenGame,
    onMove: coop ? (x: number, y: number) => remoteSession.sendPos(x, y) : undefined,
  };
  const world2d = (
    <CasinoWorld {...worldProps} playerName={coop ? me?.name ?? 'Du' : savedPlayerName() || 'Du'} playerColor={playerColor(coop ? meIndex : 0)} />
  );

  const viewToggle = (
    <div className="flex rounded-xl border border-line bg-black/30 p-0.5 text-xs font-semibold">
      {(['3d', '2d'] as const).map((m) => (
        <button
          key={m}
          onClick={() => setMode(m)}
          aria-pressed={mode === m}
          className={`rounded-lg px-3 py-1.5 transition max-md:h-11 max-md:min-w-11 ${mode === m ? 'bg-gold/20 text-gold-bright' : 'text-muted hover:text-text'}`}
        >
          {m === '3d' ? '3D' : '2D'}
          <span className="max-md:hidden">{m === '3d' ? ' · Ego-Perspektive' : ' · Karte'}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 max-md:px-3 max-md:pt-3 sm:px-6">
      <div className="mb-5 flex items-center justify-between gap-3 max-md:mb-2">
        <button
          onClick={onLeave}
          className="group flex items-center gap-2 rounded-xl border border-line bg-white/[0.03] py-2 pl-2.5 pr-4 text-sm max-md:h-11 font-semibold text-muted transition hover:border-gold/40 hover:text-gold-bright"
        >
          {view.mode === 'multi' ? <LogOut size={17} /> : <ArrowLeft size={18} />}
          {coop ? 'Raum verlassen' : view.daily ? 'Challenge beenden' : 'Hauptmenü'}
          {view.mode === 'single' && (
            <span className="ml-1 flex items-center gap-1 text-xs font-normal text-faint max-sm:hidden">
              <Pause size={12} /> pausiert die Zeit
            </span>
          )}
        </button>
        <div className="md:hidden">{viewToggle}</div>
      </div>
      <LevelHud />
      <div className="mt-6 grid gap-6 max-md:mt-2 2xl:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <div className="mb-2 flex justify-end max-md:hidden">
            {viewToggle}
          </div>
          {mode === '3d' ? (
            <LoadGuard fallback={world2d}>
              <Suspense fallback={<CasinoLoading />}>
                <Casino3D {...worldProps} fallback={world2d} />
              </Suspense>
            </LoadGuard>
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

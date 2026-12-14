import { Gamepad2, Wifi, WifiOff } from 'lucide-react';
import { useCasino } from '../hooks/useCasino';
import { GAME_BY_ID } from '../shared/games';
import { MAX_PLAYERS } from '../shared/team';
import { titleText } from '../shared/cosmetics';
import { Avatar } from './Avatar';
import { TokenIcon } from './TokenIcon';

export const PLAYER_COLORS = ['#e9c46a', '#5ee1ff', '#b9a0ff', '#ff9fb0'];
export const playerColor = (i: number) => PLAYER_COLORS[Math.max(0, i) % PLAYER_COLORS.length];

/** Co-op: everyone in the room with connection state, current game and tokens. */
export function PlayersPanel() {
  const { view, run } = useCasino();
  const free = MAX_PLAYERS - view.players.length;
  return (
    <div className="panel rounded-2xl p-4">
      <div className="mb-3 text-sm text-muted">
        Team · {view.players.length} von {MAX_PLAYERS}
      </div>
      <ul className="flex flex-col gap-2">
        {view.players.map((p, i) => (
          <li key={p.id} className="flex items-center gap-3 rounded-xl border border-line bg-white/[0.02] px-3 py-2">
            <Avatar name={p.name} skin={p.skin} color={playerColor(i)} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <span className="truncate">{p.name}</span>
                {p.id === view.me && <span className="text-xs font-normal text-muted">(du)</span>}
              </div>
              {titleText(p.title) && <div className="truncate text-xs font-semibold text-[#9eefff]">{titleText(p.title)}</div>}
              <div className="flex items-center gap-1 text-xs text-muted">
                <Gamepad2 size={12} /> {run?.status !== 'running' ? 'Im Raum' : p.game ? GAME_BY_ID[p.game].name : 'Im Casino'}
              </div>
            </div>
            <span className="flex items-center gap-1 font-mono text-xs text-[#e9dcff]">
              {p.tokens} <TokenIcon size={13} />
            </span>
            {p.connected ? <Wifi size={15} className="text-win" aria-label="Verbunden" /> : <WifiOff size={15} className="text-lose" aria-label="Getrennt" />}
          </li>
        ))}
        {free > 0 && (
          <li className="rounded-xl border border-dashed border-line px-3 py-3 text-sm text-muted">
            {view.players.length < 2 ? 'Warte auf Mitspieler …' : free === 1 ? 'Noch ein Platz frei' : `Noch ${free} Plätze frei`}
          </li>
        )}
      </ul>
    </div>
  );
}

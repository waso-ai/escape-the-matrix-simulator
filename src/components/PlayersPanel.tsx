import { Gamepad2, Wifi, WifiOff } from 'lucide-react';
import { useCasino } from '../hooks/useCasino';
import { GAME_BY_ID } from '../shared/games';
import { TokenIcon } from './TokenIcon';

/** Co-op: both players, connection state, current game and tokens. */
export function PlayersPanel() {
  const { view } = useCasino();
  return (
    <div className="panel rounded-2xl p-4">
      <div className="mb-3 text-xs uppercase tracking-[0.18em] text-muted">Team</div>
      <ul className="flex flex-col gap-2">
        {view.players.map((p, i) => (
          <li key={p.id} className="flex items-center gap-3 rounded-xl border border-line bg-white/[0.02] px-3 py-2">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-full font-display text-sm font-black text-ink"
              style={{ background: i === 0 ? '#e9c46a' : '#5ee1ff' }}
            >
              {p.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <span className="truncate">{p.name}</span>
                {p.id === view.me && <span className="text-[10px] font-bold uppercase text-faint">(du)</span>}
              </div>
              <div className="flex items-center gap-1 text-xs text-muted">
                <Gamepad2 size={12} /> {p.game ? GAME_BY_ID[p.game].name : 'Im Casino'}
              </div>
            </div>
            <span className="flex items-center gap-1 font-mono text-xs text-[#e9dcff]">
              {p.tokens} <TokenIcon size={13} />
            </span>
            {p.connected ? <Wifi size={15} className="text-win" /> : <WifiOff size={15} className="text-lose" />}
          </li>
        ))}
        {view.players.length < 2 && <li className="rounded-xl border border-dashed border-line px-3 py-3 text-sm text-faint">Warte auf zweiten Spieler …</li>}
      </ul>
    </div>
  );
}

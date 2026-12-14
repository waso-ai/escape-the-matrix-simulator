import { AnimatePresence, motion } from 'framer-motion';
import { MessageCircle, X } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useRoom } from '../hooks/useCasino';
import { remoteSession } from '../session/RemoteSession';
import { EMOTES, EMOTE_LIMIT, type EmoteId } from '../shared/team';
import { sfx } from '../systems/SoundSystem';
import { playerColor } from './PlayersPanel';

/** Current speech bubbles by player id. */
export function useBubbles() {
  return useSyncExternalStore(remoteSession.subscribeEmotes, remoteSession.getBubbles);
}

/** Speech bubble to put over a figure. */
export function Bubble({ emote, small }: { emote: EmoteId; small?: boolean }) {
  return (
    <motion.span
      initial={{ opacity: 0, y: 6, scale: 0.8 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      className={`relative inline-block whitespace-nowrap rounded-xl bg-[#f4eee1] font-bold text-ink shadow-[0_6px_16px_rgb(0_0_0/0.5)] ${small ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm'}`}
    >
      {EMOTES[emote]}
    </motion.span>
  );
}

/** Quick chat: round button at the edge with the fixed messages, plus the partners' messages on screen. */
export function QuickChat() {
  const room = useRoom();
  const me = remoteSession.identity?.playerId;
  const bubbles = useBubbles();
  const [open, setOpen] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !boxRef.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);

  const say = (e: EmoteId) => {
    sfx.click();
    remoteSession.sendEmote(e);
    setOpen(false);
    setBlocked(true);
    window.setTimeout(() => setBlocked(false), EMOTE_LIMIT.pauseMs);
  };

  return (
    <>
      <div className="pointer-events-none fixed right-3 top-[5.5rem] z-[46] flex flex-col items-end gap-1.5" aria-live="polite">
        <AnimatePresence>
          {room.players.map((p, i) => {
            const b = bubbles[p.id];
            if (!b || p.id === me) return null;
            return (
              <motion.div key={p.id} exit={{ opacity: 0 }} className="flex items-center gap-1.5">
                <Bubble emote={b} />
                <span className="flex h-7 w-7 items-center justify-center rounded-full font-display text-xs font-black text-ink" style={{ background: playerColor(i) }} title={p.name}>
                  {p.name.slice(0, 1).toUpperCase()}
                </span>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      <div ref={boxRef} className="fixed right-3 z-[46] flex flex-col items-end gap-2" style={{ bottom: 'calc(var(--dock-h, 0px) + max(env(safe-area-inset-bottom), 0.75rem))' }}>
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.14 }}
              className="grid w-[min(20rem,calc(100vw-1.5rem))] origin-bottom-right grid-cols-2 gap-1.5 rounded-2xl border border-[#5ee1ff]/30 bg-[#0d0b12]/97 p-2 shadow-[0_20px_50px_rgb(0_0_0/0.8)]"
              role="menu"
              aria-label="Schnellnachrichten"
            >
              {(Object.keys(EMOTES) as EmoteId[]).map((e) => (
                <button key={e} role="menuitem" onClick={() => say(e)} className="h-11 rounded-xl bg-white/[0.05] px-2 text-[13px] font-semibold leading-tight text-text transition hover:bg-[#5ee1ff]/15">
                  {EMOTES[e]}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
        <button
          onClick={() => setOpen((o) => !o)}
          disabled={blocked}
          aria-label="Schnellnachricht senden"
          aria-expanded={open}
          className="flex h-12 w-12 items-center justify-center rounded-full border border-[#5ee1ff]/50 bg-[#0c1a20] text-[#9eefff] shadow-[0_10px_26px_rgb(0_0_0/0.7)] transition disabled:opacity-50"
        >
          {open ? <X size={20} /> : <MessageCircle size={20} />}
        </button>
      </div>
    </>
  );
}

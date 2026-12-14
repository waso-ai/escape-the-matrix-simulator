import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { remoteSession } from '../session/RemoteSession';
import { singleStore } from '../session/SingleStore';
import type { CasinoSession } from '../session/types';
import type { ActiveGlitch } from '../shared/glitch';
import type { RoomSnapshot } from '../shared/protocol';
import { openWagerOf } from '../shared/run';

/** The session the casino screens currently play on (solo store or co-op connection). */
export const CasinoContext = createContext<CasinoSession>(singleStore);

export function useCasino() {
  const session = useContext(CasinoContext);
  const view = useSyncExternalStore(session.subscribe, session.getView);
  const myOpenWager = openWagerOf(view.run, view.me);
  return {
    session,
    view,
    run: view.run,
    balance: view.run.balance,
    minBet: view.run.minBet,
    running: view.run.status === 'running',
    inRound: myOpenWager > 0,
    myOpenWager,
  };
}

/** Re-render whenever the solo profile changes. */
export function useSolo() {
  useSyncExternalStore(singleStore.subscribe, singleStore.getVersion);
  return singleStore;
}

/** Re-render whenever the co-op room changes. */
export function useRemote() {
  useSyncExternalStore(remoteSession.subscribe, remoteSession.getVersion);
  return remoteSession;
}

/**
 * The current co-op room for pages inside a room. Keeps the last known state after
 * leaving, because the page still renders while it fades out.
 */
export function useRoom(): RoomSnapshot {
  const { room } = useRemote();
  const last = useRef(room);
  if (room) last.current = room;
  return last.current!;
}

/** Animation speed factor (settings live in the solo profile, also used in co-op). */
export function useSpeed() {
  const fast = useSyncExternalStore(singleStore.subscribe, () => singleStore.getProfile().settings.fastAnimations);
  return fast ? 0.45 : 1;
}

/** The current glitch event with its countdown, null when everything is normal. */
export function useGlitch(): { glitch: ActiveGlitch; active: boolean; leftMs: number } | null {
  const session = useContext(CasinoContext);
  const { run } = useCasino();
  const glitch = run.status === 'running' ? run.glitch : null;
  const [playMs, setPlayMs] = useState(() => session.getPlayMs());
  useEffect(() => {
    if (!glitch) return;
    const update = () => setPlayMs(session.getPlayMs());
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [glitch?.id, session]);
  if (!glitch || playMs >= glitch.endsAt) return null;
  return { glitch, active: playMs >= glitch.startsAt, leftMs: glitch.endsAt - Math.max(playMs, glitch.startsAt) };
}

/** Remaining level time in ms, refreshed ~10× per second. */
export function useTimeLeft() {
  const session = useContext(CasinoContext);
  const [left, setLeft] = useState(() => session.getTimeLeft());
  useEffect(() => {
    const update = () => setLeft(session.getTimeLeft());
    const id = window.setInterval(update, 100);
    document.addEventListener('visibilitychange', update); // right value at once when coming back
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', update);
    };
  }, [session]);
  return left;
}

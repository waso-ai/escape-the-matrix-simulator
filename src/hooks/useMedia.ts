import { useCallback, useSyncExternalStore } from 'react';

function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (cb: () => void) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}

/** Below Tailwind's `md` breakpoint. */
export const useIsPhone = () => useMedia('(max-width: 767px)');

const TOUCH = '(hover: none) and (pointer: coarse)';
/** The main input is a finger (phone, tablet). */
export const useIsTouch = () => useMedia(TOUCH);
export const isTouchDevice = () => window.matchMedia(TOUCH).matches;

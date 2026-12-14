import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useIsPhone } from '../hooks/useMedia';

/**
 * Stake and main action of a game. On large screens a normal panel beside the table,
 * on phones a fixed bar at the bottom, so you never have to scroll to play.
 */
export function ActionDock({ children }: { children: ReactNode }) {
  const phone = useIsPhone();
  const ref = useRef<HTMLDivElement>(null);

  // The page keeps exactly as much space free as the bar needs.
  useEffect(() => {
    const el = ref.current;
    const root = document.documentElement;
    if (!phone || !el) return;
    const ro = new ResizeObserver(() => root.style.setProperty('--dock-h', `${el.offsetHeight}px`));
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--dock-h');
    };
  }, [phone]);

  if (!phone) return <div data-dock className="panel flex flex-col gap-4 rounded-2xl p-5">{children}</div>;
  return createPortal(
    <div
      ref={ref}
      data-dock
      className="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2 border-t border-gold/25 bg-[#0d0b12]/95 px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-3 shadow-[0_-18px_40px_rgb(0_0_0/0.6)] backdrop-blur"
    >
      {children}
    </div>,
    document.body,
  );
}

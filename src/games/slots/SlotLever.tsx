import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { useRef } from 'react';
import { sfx } from '../../systems/SoundSystem';

const TRAVEL = 150; // px the knob can be pulled down
const TRIGGER = 0.6; // fraction of TRAVEL that counts as a pull

/**
 * Pullable slot-machine lever. Drag the red knob down (mouse or touch) or simply
 * click it — once pulled far enough it fires `onPull` and springs back up.
 */
export function SlotLever({ onPull, disabled }: { onPull: () => void; disabled?: boolean }) {
  const y = useMotionValue(0);
  const drag = useRef<{ startY: number; fired: boolean } | null>(null);
  const PIVOT = 146;
  const knobY = useTransform(y, (v) => v * 0.98);
  const knobCenter = useTransform(knobY, (v) => 28 + v);
  const stickTop = useTransform(knobCenter, (c) => Math.min(c, PIVOT));
  const stickHeight = useTransform(knobCenter, (c) => Math.abs(PIVOT - c));

  const release = () => {
    animate(y, 0, { type: 'spring', stiffness: 420, damping: 14 });
  };

  const fire = () => {
    if (drag.current) drag.current.fired = true;
    sfx.reelStop();
    onPull();
  };

  const clickPull = () => {
    if (disabled) return;
    animate(y, TRAVEL, { duration: 0.18, ease: 'easeIn' }).then(() => {
      fire();
      release();
    });
  };

  return (
    <div className="relative flex h-[260px] w-16 select-none flex-col items-center" aria-label="Hebel ziehen">
      {/* mount */}
      <div className="absolute left-0 top-[118px] h-14 w-7 rounded-r-xl border border-gold/50 bg-gradient-to-b from-[#3a2a12] to-[#140d05]" />
      <div className="absolute left-3 top-[132px] h-7 w-7 rounded-full border-2 border-gold bg-gradient-to-b from-gold-bright to-gold-deep shadow-[0_0_12px_rgb(233_196_106/0.5)]" />
      {/* stick: always spans from the pivot (y=146) to the knob centre */}
      <motion.div className="absolute left-[22px] w-2.5 rounded-full bg-gradient-to-r from-[#8a8a96] via-[#f0f0f5] to-[#8a8a96]" style={{ top: stickTop, height: stickHeight }} />
      {/* knob */}
      <motion.button
        type="button"
        disabled={disabled}
        aria-label="Hebel ziehen"
        className="absolute left-[7px] top-[6px] h-11 w-11 cursor-grab touch-none rounded-full border-2 border-[#7a1020] bg-[radial-gradient(circle_at_35%_30%,#ff8a96,#c8283c_55%,#6a0f1c)] shadow-[0_8px_18px_rgb(0_0_0/0.6)] active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-60"
        style={{ y: knobY }}
        whileHover={disabled ? undefined : { scale: 1.08 }}
        onPointerDown={(e) => {
          if (disabled) return;
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          drag.current = { startY: e.clientY, fired: false };
        }}
        onPointerMove={(e) => {
          if (!drag.current || disabled) return;
          const v = Math.max(0, Math.min(TRAVEL, e.clientY - drag.current.startY));
          y.set(v);
          if (!drag.current.fired && v >= TRAVEL * TRIGGER) fire();
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (!d) return;
          const moved = Math.abs(e.clientY - d.startY);
          if (!d.fired && moved < 6) clickPull();
          else release();
        }}
        onPointerCancel={() => {
          drag.current = null;
          release();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            clickPull();
          }
        }}
      />
      <span className="absolute bottom-0 text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Ziehen</span>
    </div>
  );
}

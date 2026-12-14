import type { CSSProperties } from 'react';
import { getSkin } from '../shared/cosmetics';

/** Round figure with the first letter. The ring keeps the player's colour, the skin fills the inside. */
export function avatarStyle(skinId: string, color: string): CSSProperties {
  const s = getSkin(skinId);
  if (!s.body) return { background: color, color: '#16121c' };
  const metal = s.metal > 0.5 ? `linear-gradient(140deg, #ffffffcc 0%, ${s.body} 35%, ${s.sleeve} 100%)` : `radial-gradient(circle at 35% 30%, color-mix(in oklab, ${s.body} 70%, white), ${s.body} 65%)`;
  return {
    background: metal,
    color: s.visor,
    borderColor: color,
    opacity: Math.max(0.75, s.opacity),
    ...(s.glow >= 0.4 ? { boxShadow: `0 0 14px ${s.body === '#0d3d20' ? '#3dff8b' : s.body}aa` } : {}),
  };
}

export function Avatar({ name, skin, color, size = 36 }: { name: string; skin: string; color: string; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full border-2 font-display font-black"
      style={{ width: size, height: size, fontSize: size * 0.4, borderColor: color, ...avatarStyle(skin, color) }}
      aria-hidden
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

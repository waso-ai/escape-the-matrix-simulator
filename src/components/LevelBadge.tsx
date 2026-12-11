import type { LevelDefinition } from '../shared/levels';

/** Hexagonal rank badge tinted in the level's colour. */
export function LevelBadge({ level, size = 40 }: { level: LevelDefinition; size?: number }) {
  const { accent, accentSoft } = level.theme;
  const gid = `badge-${level.id}-${size}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden className="shrink-0 drop-shadow-[0_4px_12px_rgb(0_0_0/0.5)]">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="0.25" stopColor={accent} />
          <stop offset="1" stopColor={accentSoft} />
        </linearGradient>
      </defs>
      <path d="M24 2l19 11v22L24 46 5 35V13z" fill={`url(#${gid})`} />
      <path d="M24 6.5l15.2 8.8v17.4L24 41.5 8.8 32.7V15.3z" fill="#0b0a0f" opacity="0.85" />
      <text
        x="24"
        y="30.5"
        textAnchor="middle"
        fontFamily="Cinzel, serif"
        fontWeight="900"
        fontSize="17"
        fill={accent}
      >
        {level.id}
      </text>
    </svg>
  );
}

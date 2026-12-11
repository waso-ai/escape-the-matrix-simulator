import { formatCompact } from '../systems/EconomySystem';

const PALETTE = [
  { base: '#e9e4d8', edge: '#8c8574', text: '#1b1820' },
  { base: '#c8283c', edge: '#f4eee1', text: '#fff' },
  { base: '#1f6fd1', edge: '#f4eee1', text: '#fff' },
  { base: '#138a5a', edge: '#f4eee1', text: '#fff' },
  { base: '#1b1820', edge: '#e9c46a', text: '#e9c46a' },
  { base: '#7c3aed', edge: '#f4eee1', text: '#fff' },
];

/** Casino chip rendered in SVG. `tier` picks the colour. */
export function Chip({ value, tier, size = 44 }: { value: number; tier: number; size?: number }) {
  const c = PALETTE[Math.min(tier, PALETTE.length - 1)];
  const label = formatCompact(value);
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden className="drop-shadow-[0_3px_4px_rgb(0_0_0/0.55)]">
      <circle cx="24" cy="24" r="22" fill={c.base} />
      {Array.from({ length: 8 }).map((_, i) => (
        <rect key={i} x="21" y="2" width="6" height="8" rx="1" fill={c.edge} transform={`rotate(${i * 45} 24 24)`} />
      ))}
      <circle cx="24" cy="24" r="15" fill={c.base} stroke={c.edge} strokeWidth="1.2" strokeDasharray="3 2" />
      <text
        x="24"
        y="24.5"
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="Manrope, sans-serif"
        fontWeight="800"
        fontSize={label.length > 4 ? 9 : label.length > 3 ? 10.5 : 12.5}
        fill={c.text}
      >
        {label}
      </text>
    </svg>
  );
}

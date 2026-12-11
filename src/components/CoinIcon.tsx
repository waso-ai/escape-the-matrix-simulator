export function CoinIcon({ size = 18, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <defs>
        <linearGradient id="coin-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1c4" />
          <stop offset="0.5" stopColor="#e9c46a" />
          <stop offset="1" stopColor="#9c7428" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="10.5" fill="url(#coin-g)" stroke="#6b4e17" strokeWidth="1" />
      <circle cx="12" cy="12" r="7.2" fill="none" stroke="#8a6420" strokeWidth="1.2" opacity="0.7" />
      <path d="M12 7.5l1.4 2.9 3.1.4-2.3 2.2.6 3.1-2.8-1.5-2.8 1.5.6-3.1-2.3-2.2 3.1-.4z" fill="#7a5718" opacity="0.85" />
    </svg>
  );
}

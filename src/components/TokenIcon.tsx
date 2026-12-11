export function TokenIcon({ size = 18, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <defs>
        <linearGradient id="tok-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e9dcff" />
          <stop offset="0.5" stopColor="#a67cff" />
          <stop offset="1" stopColor="#5b34b8" />
        </linearGradient>
      </defs>
      <path d="M12 1.5l9 5.2v10.6l-9 5.2-9-5.2V6.7z" fill="url(#tok-g)" stroke="#3b1f80" strokeWidth="0.8" />
      <path d="M12 6l4.8 2.8v5.6L12 17.2l-4.8-2.8V8.8z" fill="none" stroke="#f3ecff" strokeWidth="1.2" opacity="0.8" />
    </svg>
  );
}

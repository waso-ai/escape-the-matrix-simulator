/** Hand-built SVG illustrations for the game cards. */

const RED = '#c8283c';
const BLK = '#16131b';

export function WheelArt() {
  const colors = ['#3a3445', '#1f6fd1', '#3a3445', '#138a5a', '#3a3445', '#b38cff', '#3a3445', '#1f6fd1', '#3a3445', '#e9c46a', '#3a3445', '#138a5a'];
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full">
      <g className="origin-center transition-transform duration-[1500ms] ease-out group-hover:rotate-[150deg]" style={{ transformBox: 'fill-box' }}>
        {colors.map((c, i) => {
          const a0 = (i / 12) * Math.PI * 2;
          const a1 = ((i + 1) / 12) * Math.PI * 2;
          const p = (a: number, r: number) => `${100 + Math.sin(a) * r},${100 - Math.cos(a) * r}`;
          return <path key={i} d={`M100,100 L${p(a0, 80)} A80,80 0 0 1 ${p(a1, 80)}Z`} fill={c} stroke="#0b0a0f" strokeWidth="1.5" />;
        })}
        <circle cx="100" cy="100" r="82" fill="none" stroke="#e9c46a" strokeWidth="5" />
        <circle cx="100" cy="100" r="22" fill="#14111a" stroke="#e9c46a" strokeWidth="3" />
      </g>
      <path d="M90 6 L110 6 L100 26 Z" fill="#ff6b8b" stroke="#fff1c4" strokeWidth="2" />
    </svg>
  );
}

export function CrashArt() {
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full">
      <path d="M20 170 Q90 165 120 120 T175 35" fill="none" stroke="#e9c46a" strokeWidth="5" strokeLinecap="round" />
      <path d="M20 170 Q90 165 120 120 T175 35 L175 175 L20 175Z" fill="#e9c46a" opacity="0.12" />
      <g className="transition-transform duration-500 group-hover:-translate-y-2 group-hover:translate-x-2">
        <path d="M168 28 l14 -14 -4 20 -6 6 z" fill="#ff6b8b" />
        <ellipse cx="166" cy="40" rx="9" ry="18" transform="rotate(45 166 40)" fill="#f4eee1" />
        <circle cx="168" cy="38" r="4" fill="#5ee1ff" />
      </g>
      <text x="40" y="70" fontFamily="JetBrains Mono, monospace" fontWeight="700" fontSize="30" fill="#4fe39a">×2,47</text>
    </svg>
  );
}

export function CoinflipArt() {
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full">
      <defs>
        <radialGradient id="cf-g" cx="0.35" cy="0.3" r="0.75">
          <stop offset="0" stopColor="#fff1c4" />
          <stop offset="0.5" stopColor="#e9c46a" />
          <stop offset="1" stopColor="#8a6420" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="178" rx="46" ry="7" fill="#000" opacity="0.4" />
      <g className="origin-center transition-transform duration-700 group-hover:-translate-y-3 group-hover:[transform:rotateY(180deg)]" style={{ transformBox: 'fill-box' }}>
        <circle cx="100" cy="96" r="62" fill="url(#cf-g)" stroke="#6b4a14" strokeWidth="4" />
        <circle cx="100" cy="96" r="48" fill="none" stroke="#6b4a14" strokeWidth="2" strokeDasharray="4 4" opacity="0.6" />
        <path d="M70 112l6-30 14 14 10-22 10 22 14-14 6 30z" fill="#6b4a14" />
        <rect x="70" y="115" width="60" height="7" rx="3" fill="#6b4a14" />
      </g>
    </svg>
  );
}

export function HiloArt() {
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full">
      <rect x="62" y="40" width="76" height="110" rx="10" fill="#f4eee1" stroke="#c9b98f" />
      <text x="74" y="66" fontFamily="Cinzel" fontWeight="900" fontSize="20" fill={RED}>7</text>
      <text x="100" y="112" textAnchor="middle" fontSize="40" fill={RED}>♦</text>
      <g className="transition-transform duration-500 group-hover:-translate-y-2">
        <path d="M160 70 l16 22 h-10 v22 h-12 v-22 h-10z" fill="#4fe39a" />
      </g>
      <g className="transition-transform duration-500 group-hover:translate-y-2">
        <path d="M40 130 l16 -22 h-10 v-22 h-12 v22 h-10z" fill="#ff6b6b" transform="rotate(180 40 110)" />
      </g>
    </svg>
  );
}

export function PlinkoArt() {
  const pegs: [number, number][] = [];
  for (let r = 0; r < 6; r++) for (let j = 0; j < r + 3; j++) pegs.push([100 + (j - (r + 2) / 2) * 22, 40 + r * 22]);
  const colors = ['#ff6b8b', '#f2b33d', '#e9c46a', '#5d6673', '#e9c46a', '#f2b33d', '#ff6b8b'];
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full">
      {pegs.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3.5" fill="#f4eee1" opacity="0.8" />
      ))}
      {colors.map((c, i) => (
        <rect key={i} x={23 + i * 22} y="168" width="18" height="16" rx="4" fill={c} />
      ))}
      <circle cx="100" cy="22" r="8" fill="#ffe4a0" className="transition-transform duration-700 group-hover:translate-x-[11px] group-hover:translate-y-[130px]" />
    </svg>
  );
}

export function MinesArt() {
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full">
      {Array.from({ length: 9 }).map((_, i) => {
        const x = 40 + (i % 3) * 42;
        const y = 40 + Math.floor(i / 3) * 42;
        const gem = i === 1 || i === 5 || i === 6;
        const bomb = i === 8;
        return (
          <g key={i}>
            <rect x={x} y={y} width="36" height="36" rx="8" fill={gem ? 'rgb(79 227 154 / 0.18)' : bomb ? 'rgb(255 107 107 / 0.2)' : '#201c29'} stroke={gem ? '#4fe39a' : bomb ? '#ff6b6b' : '#3a3445'} />
            {gem && <path d={`M${x + 18} ${y + 8} l10 9 -10 13 -10 -13z`} fill="#5ee1ff" />}
            {bomb && (
              <g className="origin-center transition-transform duration-500 group-hover:scale-125" style={{ transformBox: 'fill-box' }}>
                <circle cx={x + 18} cy={y + 20} r="9" fill="#ff6b6b" />
                <rect x={x + 16} y={y + 6} width="4" height="6" fill="#ff6b6b" />
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function RouletteArt() {
  const n = 18;
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full">
      <defs>
        <radialGradient id="ra-rim" cx="0.5" cy="0.4" r="0.6">
          <stop offset="0" stopColor="#6b4a22" />
          <stop offset="1" stopColor="#2a1a0b" />
        </radialGradient>
        <radialGradient id="ra-hub" cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#fff1c4" />
          <stop offset="0.5" stopColor="#e9c46a" />
          <stop offset="1" stopColor="#7a5718" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="100" r="92" fill="url(#ra-rim)" stroke="#e9c46a" strokeOpacity="0.5" strokeWidth="2" />
      <g className="origin-center transition-transform duration-[1500ms] ease-out group-hover:rotate-[160deg]" style={{ transformBox: 'fill-box' }}>
        {Array.from({ length: n }).map((_, i) => {
          const a0 = (i / n) * Math.PI * 2;
          const a1 = ((i + 1) / n) * Math.PI * 2;
          const r = 80;
          const p = (a: number, rr: number) => `${100 + Math.sin(a) * rr},${100 - Math.cos(a) * rr}`;
          return (
            <path
              key={i}
              d={`M${p(a0, 42)} L${p(a0, r)} A${r},${r} 0 0 1 ${p(a1, r)} L${p(a1, 42)} A42,42 0 0 0 ${p(a0, 42)}Z`}
              fill={i === 0 ? '#138a5a' : i % 2 ? RED : BLK}
              stroke="#e9c46a"
              strokeOpacity="0.35"
              strokeWidth="0.8"
            />
          );
        })}
        <circle cx="100" cy="100" r="42" fill="#1c140a" stroke="#e9c46a" strokeOpacity="0.6" />
        {Array.from({ length: 4 }).map((_, i) => (
          <rect key={i} x="97" y="62" width="6" height="76" rx="3" fill="url(#ra-hub)" transform={`rotate(${i * 45} 100 100)`} />
        ))}
        <circle cx="100" cy="100" r="11" fill="url(#ra-hub)" />
      </g>
      <circle cx="100" cy="27" r="6" fill="#f5f2ea" stroke="#999" strokeWidth="0.6" />
    </svg>
  );
}

export function SlotsArt() {
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full">
      <defs>
        <linearGradient id="sa-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a2a12" />
          <stop offset="1" stopColor="#140d05" />
        </linearGradient>
        <linearGradient id="sa-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1c4" />
          <stop offset="0.5" stopColor="#e9c46a" />
          <stop offset="1" stopColor="#7a5718" />
        </linearGradient>
      </defs>
      <rect x="28" y="30" width="134" height="150" rx="18" fill="url(#sa-body)" stroke="url(#sa-gold)" strokeWidth="3" />
      <rect x="42" y="18" width="106" height="24" rx="10" fill="url(#sa-gold)" />
      <text x="95" y="36" textAnchor="middle" fontFamily="Cinzel" fontWeight="900" fontSize="14" fill="#2a1a05">JACKPOT</text>
      <rect x="42" y="58" width="106" height="64" rx="8" fill="#0b0a0f" stroke="#e9c46a" strokeOpacity="0.4" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={47 + i * 34} y="62" width="30" height="56" rx="5" fill="#f4eee1" />
          <text
            x={62 + i * 34}
            y="101"
            textAnchor="middle"
            fontFamily="Cinzel"
            fontWeight="900"
            fontSize="28"
            fill={RED}
            className="transition-transform"
          >
            7
          </text>
        </g>
      ))}
      <line x1="42" y1="90" x2="148" y2="90" stroke="#ff6b8b" strokeWidth="1.5" strokeOpacity="0.8" />
      <rect x="54" y="136" width="82" height="14" rx="7" fill="#0b0a0f" stroke="#e9c46a" strokeOpacity="0.4" />
      <circle cx="70" cy="165" r="5" fill="#4fe39a" />
      <circle cx="95" cy="165" r="5" fill="#e9c46a" />
      <circle cx="120" cy="165" r="5" fill={RED} />
      <g className="origin-[170px_70px] transition-transform duration-500 group-hover:rotate-[28deg]">
        <rect x="166" y="70" width="6" height="56" rx="3" fill="url(#sa-gold)" />
        <circle cx="169" cy="66" r="10" fill={RED} stroke="#7a1020" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

export function BlackjackArt() {
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full">
      <g className="origin-[100px_170px] transition-transform duration-500 group-hover:-rotate-6">
        <rect x="38" y="44" width="78" height="112" rx="9" fill="#f4eee1" stroke="#c9b98f" transform="rotate(-14 77 100)" />
        <g transform="rotate(-14 77 100)">
          <text x="48" y="68" fontFamily="Cinzel" fontWeight="900" fontSize="18" fill={BLK}>A</text>
          <text x="77" y="114" textAnchor="middle" fontSize="40" fill={BLK}>♠</text>
        </g>
      </g>
      <g className="origin-[100px_170px] transition-transform duration-500 group-hover:rotate-6">
        <rect x="86" y="40" width="78" height="112" rx="9" fill="#f4eee1" stroke="#c9b98f" transform="rotate(10 125 96)" />
        <g transform="rotate(10 125 96)">
          <text x="96" y="64" fontFamily="Cinzel" fontWeight="900" fontSize="18" fill={RED}>K</text>
          <text x="125" y="110" textAnchor="middle" fontSize="40" fill={RED}>♥</text>
        </g>
      </g>
      <g>
        <ellipse cx="100" cy="176" rx="34" ry="8" fill="#000" opacity="0.35" />
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(0 ${-i * 6})`}>
            <ellipse cx="100" cy="172" rx="26" ry="8" fill={i === 2 ? '#e9c46a' : '#9c7428'} stroke="#5a3f10" />
          </g>
        ))}
        <text x="100" y="163" textAnchor="middle" fontFamily="Cinzel" fontWeight="900" fontSize="10" fill="#3a2805">21</text>
      </g>
    </svg>
  );
}

export function DiceArt() {
  const pip = (cx: number, cy: number) => <circle cx={cx} cy={cy} r="5" fill={BLK} />;
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full">
      <g className="origin-[80px_110px] transition-transform duration-500 group-hover:-rotate-12">
        <rect x="36" y="66" width="88" height="88" rx="18" fill="#f4eee1" stroke="#c9b98f" strokeWidth="2" transform="rotate(-12 80 110)" />
        <g transform="rotate(-12 80 110)">
          {pip(58, 88)}
          {pip(80, 110)}
          {pip(102, 132)}
          {pip(102, 88)}
          {pip(58, 132)}
        </g>
      </g>
      <g className="origin-[132px_86px] transition-transform duration-500 group-hover:rotate-12">
        <rect x="96" y="48" width="74" height="74" rx="15" fill={RED} stroke="#7a1020" strokeWidth="2" transform="rotate(14 133 85)" />
        <g transform="rotate(14 133 85)">
          <circle cx="115" cy="67" r="4.5" fill="#f4eee1" />
          <circle cx="151" cy="103" r="4.5" fill="#f4eee1" />
          <circle cx="133" cy="85" r="4.5" fill="#f4eee1" />
        </g>
      </g>
    </svg>
  );
}

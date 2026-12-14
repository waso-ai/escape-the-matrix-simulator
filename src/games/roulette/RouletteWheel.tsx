import { motion } from 'framer-motion';
import { memo } from 'react';
import { WHEEL_ORDER, colorOf } from '../../shared/logic/roulette';

const SEG = 360 / WHEEL_ORDER.length;
const FILL = { red: '#c8283c', black: '#17141c', green: '#11875a' };
const EASE = [0.1, 0.6, 0.12, 1] as const;

interface Props {
  wheelRotation: number;
  ballRotation: number;
  spinning: boolean;
  duration: number;
  result: number | null;
}

function polar(angleDeg: number, r: number) {
  const a = (angleDeg * Math.PI) / 180;
  return { x: 200 + Math.sin(a) * r, y: 200 - Math.cos(a) * r };
}

function ringSegment(i: number, r0: number, r1: number) {
  const a0 = i * SEG - SEG / 2;
  const a1 = i * SEG + SEG / 2;
  const p0 = polar(a0, r0);
  const p1 = polar(a0, r1);
  const p2 = polar(a1, r1);
  const p3 = polar(a1, r0);
  return `M${p0.x},${p0.y} L${p1.x},${p1.y} A${r1},${r1} 0 0 1 ${p2.x},${p2.y} L${p3.x},${p3.y} A${r0},${r0} 0 0 0 ${p0.x},${p0.y}Z`;
}

/** Wheel face — memoised, it never changes except for the highlighted pocket. */
const WheelFace = memo(function WheelFace({ highlight }: { highlight: number | null }) {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full">
      <defs>
        <radialGradient id="rw-gold" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#fff1c4" />
          <stop offset="0.45" stopColor="#e9c46a" />
          <stop offset="1" stopColor="#6b4a14" />
        </radialGradient>
        <radialGradient id="rw-cone" cx="0.5" cy="0.4" r="0.6">
          <stop offset="0" stopColor="#3b2610" />
          <stop offset="1" stopColor="#140c05" />
        </radialGradient>
      </defs>
      {WHEEL_ORDER.map((n, i) => {
        const t = polar(i * SEG, 146);
        return (
          <g key={n}>
            <path d={ringSegment(i, 120, 164)} fill={FILL[colorOf(n)]} stroke="#e9c46a" strokeOpacity="0.55" strokeWidth="0.8" />
            <text
              x={t.x}
              y={t.y}
              transform={`rotate(${i * SEG} ${t.x} ${t.y})`}
              textAnchor="middle"
              dominantBaseline="central"
              fontFamily="Manrope, sans-serif"
              fontWeight="800"
              fontSize="12.5"
              fill="#f4eee1"
            >
              {n}
            </text>
            <path
              d={ringSegment(i, 100, 120)}
              fill={n === highlight ? '#e9c46a' : '#1a120a'}
              fillOpacity={n === highlight ? 0.55 : 1}
              stroke="#e9c46a"
              strokeOpacity="0.45"
              strokeWidth="0.7"
            />
          </g>
        );
      })}
      <circle cx="200" cy="200" r="100" fill="url(#rw-cone)" stroke="#e9c46a" strokeOpacity="0.5" />
      {Array.from({ length: 8 }).map((_, i) => {
        const p = polar(i * 45 + 22.5, 78);
        return <circle key={i} cx={p.x} cy={p.y} r="4" fill="url(#rw-gold)" />;
      })}
      {Array.from({ length: 4 }).map((_, i) => (
        <rect key={i} x="194" y="132" width="12" height="136" rx="6" fill="url(#rw-gold)" transform={`rotate(${i * 45} 200 200)`} />
      ))}
      <circle cx="200" cy="200" r="22" fill="url(#rw-gold)" stroke="#6b4a14" />
      <circle cx="200" cy="200" r="8" fill="#fff1c4" />
    </svg>
  );
});

export function RouletteWheel({ wheelRotation, ballRotation, spinning, duration, result }: Props) {
  const transition = { duration: spinning ? duration : 0, ease: EASE };
  return (
    <div className="relative aspect-square w-full max-w-[380px] max-md:max-w-[200px] rounded-full shadow-[0_30px_80px_-20px_rgb(0_0_0/0.9),0_0_70px_-10px_rgb(233_196_106/0.25)]">
      {/* Static bowl */}
      <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full">
        <defs>
          <radialGradient id="rw-wood" cx="0.5" cy="0.45" r="0.55">
            <stop offset="0.7" stopColor="#4a2f14" />
            <stop offset="1" stopColor="#1e1207" />
          </radialGradient>
          <linearGradient id="rw-rim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff1c4" />
            <stop offset="0.5" stopColor="#e9c46a" />
            <stop offset="1" stopColor="#6b4a14" />
          </linearGradient>
        </defs>
        <circle cx="200" cy="200" r="198" fill="url(#rw-wood)" />
        <circle cx="200" cy="200" r="196" fill="none" stroke="url(#rw-rim)" strokeWidth="3" />
        <circle cx="200" cy="200" r="170" fill="#0e0905" stroke="#e9c46a" strokeOpacity="0.25" />
      </svg>

      {/* Rotating wheel */}
      <motion.div className="absolute inset-0" initial={false} animate={{ rotate: wheelRotation }} transition={transition}>
        <WheelFace highlight={spinning ? null : result} />
      </motion.div>

      {/* Ball orbit layer (rotates opposite to the wheel, lands at the top marker) */}
      <motion.div className="pointer-events-none absolute inset-0" initial={false} animate={{ rotate: ballRotation }} transition={transition}>
        <svg viewBox="0 0 400 400" className="h-full w-full">
          <defs>
            <radialGradient id="rw-ball" cx="0.35" cy="0.3" r="0.7">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="0.6" stopColor="#dcd6c8" />
              <stop offset="1" stopColor="#8e877a" />
            </radialGradient>
          </defs>
          <motion.circle
            cx="200"
            r="7.5"
            fill="url(#rw-ball)"
            initial={false}
            animate={{ cy: spinning ? [16, 16, 26, 74, 82, 90] : 90 }}
            transition={{ duration: spinning ? duration : 0, times: [0, 0.5, 0.66, 0.8, 0.9, 1], ease: 'easeOut' }}
            style={{ filter: 'drop-shadow(0 2px 2px rgb(0 0 0 / 0.6))' }}
          />
        </svg>
      </motion.div>

      {/* Marker */}
      <svg viewBox="0 0 400 400" className="pointer-events-none absolute inset-0 h-full w-full">
        <path d="M188 0 L212 0 L200 18 Z" fill="#e9c46a" stroke="#6b4a14" />
      </svg>
    </div>
  );
}

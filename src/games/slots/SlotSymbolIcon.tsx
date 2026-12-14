import { Bell, Cherry, Citrus, Clover, Crown, Gem } from 'lucide-react';
import type { SymbolId } from '../../shared/logic/slots';

const STYLE: Record<SymbolId, { color: string; glow: string }> = {
  cherry: { color: '#ff4d6a', glow: 'rgb(255 77 106 / 0.45)' },
  lemon: { color: '#ffe066', glow: 'rgb(255 224 102 / 0.4)' },
  bell: { color: '#f2b33d', glow: 'rgb(242 179 61 / 0.45)' },
  clover: { color: '#4fe39a', glow: 'rgb(79 227 154 / 0.4)' },
  gem: { color: '#5ee1ff', glow: 'rgb(94 225 255 / 0.5)' },
  seven: { color: '#ff3b52', glow: 'rgb(255 59 82 / 0.55)' },
  crown: { color: '#ffe4a0', glow: 'rgb(255 228 160 / 0.7)' },
};

export function SlotSymbolIcon({ id, size = 44 }: { id: SymbolId; size?: number }) {
  const s = STYLE[id];
  const props = { size, color: s.color, strokeWidth: 1.8, style: { filter: `drop-shadow(0 0 10px ${s.glow})` } };
  switch (id) {
    case 'cherry':
      return <Cherry {...props} />;
    case 'lemon':
      return <Citrus {...props} />;
    case 'bell':
      return <Bell {...props} />;
    case 'clover':
      return <Clover {...props} />;
    case 'gem':
      return <Gem {...props} />;
    case 'crown':
      return <Crown {...props} fill="rgb(233 196 106 / 0.25)" />;
    case 'seven':
      return (
        <span
          className="font-display font-black leading-none"
          style={{
            fontSize: size * 1.05,
            color: s.color,
            WebkitTextStroke: '1.5px #ffe4a0',
            filter: `drop-shadow(0 0 10px ${s.glow})`,
          }}
        >
          7
        </span>
      );
  }
}

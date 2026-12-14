import { Component, type ReactNode } from 'react';

/** Shown while the 3D casino (a large download) is on its way. Same frame as the real view, so nothing jumps. */
export function CasinoLoading() {
  return (
    <div
      className="relative flex aspect-[4/5] w-full flex-col items-center justify-center gap-5 overflow-hidden rounded-[28px] border border-gold/25 bg-[radial-gradient(ellipse_at_50%_60%,#1d1422,#07060a_75%)] md:aspect-video"
      style={{ maxHeight: '74vh' }}
      role="status"
    >
      {/* Vanishing floor lines: the room being drawn */}
      <div className="loading-floor pointer-events-none absolute inset-x-[-40%] bottom-0 h-1/2 opacity-60" />
      <div className="relative h-24 w-24">
        <svg viewBox="0 0 100 100" className="loading-wheel h-full w-full">
          {Array.from({ length: 12 }).map((_, i) => (
            <path key={i} d="M50 50 L50 6 A44 44 0 0 1 72 11.9 Z" transform={`rotate(${i * 30} 50 50)`} fill={i === 0 ? '#11875a' : i % 2 ? '#c8283c' : '#16131b'} stroke="#e9c46a" strokeWidth="0.8" />
          ))}
          <circle cx="50" cy="50" r="22" fill="#14111a" stroke="#e9c46a" strokeWidth="2" />
          <circle cx="50" cy="50" r="46" fill="none" stroke="#e9c46a" strokeWidth="3" />
        </svg>
      </div>
      <div className="relative text-center">
        <div className="font-display text-xl font-bold text-gold-gradient">Das Casino wird aufgebaut</div>
        <div className="mt-1 text-sm text-muted">Tische, Lichter und deine Hände werden geladen …</div>
      </div>
      <div className="relative h-1 w-48 overflow-hidden rounded-full bg-white/10">
        <div className="loading-bar h-full w-1/3 rounded-full bg-gold" />
      </div>
    </div>
  );
}

/** If the 3D part can't be loaded (offline, old cache after an update) the 2D map takes over. */
export class LoadGuard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

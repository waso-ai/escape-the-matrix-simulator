import { AnimatePresence, motion } from 'framer-motion';
import { Clock, RotateCcw, ShoppingBag, Skull, Sparkles, Trophy } from 'lucide-react';
import { useEffect, useMemo, type ReactNode } from 'react';
import type { LevelSummary } from '../session/types';
import { GAME_META } from '../shared/games';
import { getLevel } from '../shared/levels';
import { getTeamLevel } from '../shared/team';
import { formatCoins } from '../systems/EconomySystem';
import { Button } from './Button';
import { CoinIcon } from './CoinIcon';
import { LevelBadge } from './LevelBadge';
import { formatClock } from './TimerDisplay';
import { TokenIcon } from './TokenIcon';

interface Props {
  summary: LevelSummary | null;
  /** Primary action, e.g. "Zum Upgrade-Shop" / "Neuer Versuch". */
  primary: { label: string; onClick: () => void; disabled?: boolean };
  secondary?: { label: string; onClick: () => void };
  note?: ReactNode;
  /** Players in the room (co-op): the next level's numbers depend on it. */
  players?: number;
}

/** Level result: celebratory sequence on success, clear breakdown on failure. */
export function LevelSummaryOverlay({ summary, primary, secondary, note, players = 1 }: Props) {
  const won = summary?.won ?? false;
  const level = summary ? getLevel(summary.levelIndex) : null;
  const next = summary ? getTeamLevel(summary.levelIndex + 1, players) : null;
  const newGames = summary && won ? GAME_META.filter((g) => g.unlockLevel === summary.levelIndex + 1) : [];

  const coins = useMemo(
    () => Array.from({ length: 26 }, (_, i) => ({ id: i, x: Math.random() * 100, d: Math.random() * 1.2, dur: 2.2 + Math.random() * 1.5, s: 14 + Math.random() * 14 })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [summary?.id],
  );

  useEffect(() => {
    if (!summary) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Enter' && !primary.disabled && primary.onClick();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [summary, primary]);

  return (
    <AnimatePresence>
      {summary && level && (
        <motion.div
          key={summary.id}
          className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/85 backdrop-blur-md" />
          {won && (
            <div className="pointer-events-none fixed inset-0 overflow-hidden">
              <motion.div
                className="absolute left-1/2 top-1/2 h-[160vmax] w-[160vmax] -translate-x-1/2 -translate-y-1/2 opacity-35"
                style={{
                  background: `repeating-conic-gradient(from 0deg, color-mix(in oklab, ${level.theme.accent} 35%, transparent) 0deg 6deg, transparent 6deg 18deg)`,
                  maskImage: 'radial-gradient(circle, black 0%, transparent 55%)',
                  WebkitMaskImage: 'radial-gradient(circle, black 0%, transparent 55%)',
                }}
                animate={{ rotate: 360 }}
                transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}
              />
              {coins.map((c) => (
                <motion.div
                  key={c.id}
                  className="pointer-events-none absolute top-0"
                  style={{ left: `${c.x}%` }}
                  initial={{ y: '-10vh', opacity: 0 }}
                  animate={{ y: '110vh', rotate: 360, opacity: [0, 1, 1, 0.7] }}
                  transition={{ duration: c.dur, delay: 0.3 + c.d, ease: 'easeIn' }}
                >
                  <CoinIcon size={c.s} />
                </motion.div>
              ))}
            </div>
          )}

          <motion.div
            className={`relative my-auto w-full max-w-xl rounded-[32px] p-6 text-center sm:p-9 ${won ? 'gold-border' : 'border border-lose/30 bg-surface'}`}
            initial={{ scale: 0.88, y: 24 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 200, damping: 20 }}
          >
            <motion.div
              initial={{ scale: 0, rotate: won ? -90 : 0 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 180, damping: 12, delay: 0.1 }}
              className="mx-auto flex w-fit justify-center"
            >
              {won ? (
                <div className="relative">
                  <motion.div className="absolute inset-0 rounded-full blur-2xl" style={{ background: level.theme.accent }} animate={{ opacity: [0.3, 0.7, 0.3] }} transition={{ duration: 2.2, repeat: Infinity }} />
                  <Trophy size={76} className="relative text-gold-bright" />
                </div>
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-full border border-lose/40 bg-lose/10">
                  {summary.failReason === 'time' ? <Clock size={38} className="text-lose" /> : <Skull size={38} className="text-lose" />}
                </div>
              )}
            </motion.div>

            <motion.div initial={{ opacity: 0, letterSpacing: '0.7em' }} animate={{ opacity: 1, letterSpacing: '0.3em' }} transition={{ delay: 0.3, duration: 0.7 }} className="mt-5 text-xs font-bold uppercase text-muted">
              {won ? 'Level abgeschlossen' : summary.failReason === 'time' ? 'Zeit abgelaufen' : 'Pleite'}
            </motion.div>
            <h2 className="mt-2 font-display text-4xl font-black sm:text-5xl" style={{ color: won ? level.theme.accent : '#ff8a96' }}>
              {won ? level.name : 'Level gescheitert'}
            </h2>

            <div className="mt-6 grid grid-cols-3 gap-2.5 text-left">
              {[
                { label: 'Kontostand', value: formatCoins(summary.balance), sub: `Ziel ${formatCoins(summary.target)}` },
                { label: 'Zeit', value: formatClock(summary.timeUsedMs), sub: `von ${formatClock(summary.timeLimitMs)}` },
                { label: 'Runden', value: String(summary.rounds), sub: `Start ${formatCoins(summary.startCapital)}` },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl border border-line bg-black/30 p-3 max-sm:p-2.5">
                  <div className="text-xs text-muted">{s.label}</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-text">{s.value}</div>
                  <div className="font-mono text-[11px] text-faint">{s.sub}</div>
                </div>
              ))}
            </div>

            {summary.quests.length > 0 && (
              <div className="mt-4 rounded-2xl border border-[#a67cff]/30 bg-[#a67cff]/[0.06] p-3 text-left">
                <div className="mb-2 flex items-center justify-between text-xs uppercase tracking-[0.16em] text-[#c7b0ff]">
                  <span>Quests in diesem Level</span>
                  <span className="flex items-center gap-1 font-mono text-sm normal-case tracking-normal text-[#e9dcff]">
                    +{summary.tokensEarned} <TokenIcon size={15} />
                  </span>
                </div>
                <ul className="space-y-1">
                  {summary.quests.map((q, i) => (
                    <motion.li key={`${q.def.id}-${i}`} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + i * 0.12 }} className="flex justify-between text-sm">
                      <span className="text-text/90">{q.def.title}</span>
                      <span className="font-mono text-[#d9c7ff]">+{q.reward}</span>
                    </motion.li>
                  ))}
                </ul>
              </div>
            )}

            {won && next && (
              <div className="mt-4 flex items-center gap-3 rounded-2xl border border-line bg-white/[0.02] p-3 text-left">
                <LevelBadge level={next} size={44} />
                <div className="min-w-0 flex-1 text-sm">
                  <div className="font-semibold">
                    Als Nächstes: <span style={{ color: next.theme.accent }}>{next.name}</span>
                  </div>
                  <div className="text-muted">
                    {formatCoins(next.startCapital)} → {formatCoins(next.target)} Coins · Mindesteinsatz {formatCoins(next.minBet)}
                  </div>
                  {newGames.length > 0 && (
                    <div className="mt-1 flex items-center gap-1 text-gold-bright">
                      <Sparkles size={14} /> Neu freigeschaltet: {newGames.map((g) => g.name).join(', ')}
                    </div>
                  )}
                </div>
              </div>
            )}

            {summary.hardcoreReset && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: [0.9, 1.04, 1] }}
                transition={{ delay: 0.4 }}
                className="mt-4 flex items-center gap-3 rounded-2xl border border-lose/60 bg-lose/15 p-3 text-left"
              >
                <Skull size={26} className="shrink-0 text-lose" />
                <div className="text-sm">
                  <div className="font-display text-base font-black text-lose">Rote Pille: {players > 1 ? 'Ihr wacht' : 'Du wachst'} bei Level 1 auf</div>
                  <div className="text-muted">Der Run beginnt von vorne, Spiele werden neu freigeschaltet. Tokens und Upgrades bleiben.</div>
                </div>
              </motion.div>
            )}
            {note && <div className="mt-4 text-sm text-muted">{note}</div>}

            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Button variant="gold" size="lg" onClick={primary.onClick} disabled={primary.disabled}>
                {won ? <ShoppingBag size={18} /> : <RotateCcw size={18} />} {primary.label}
              </Button>
              {secondary && (
                <Button size="lg" onClick={secondary.onClick}>
                  {secondary.label}
                </Button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

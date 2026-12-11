import { motion } from 'framer-motion';
import { Check, Clock, Lock, Play, ShoppingBag, Swords, User, Users } from 'lucide-react';
import { Button } from '../components/Button';
import { GameCard } from '../components/GameCard';
import { HardcoreToggle } from '../components/HardcoreToggle';
import { LevelBadge } from '../components/LevelBadge';
import { QuestPanel } from '../components/QuestPanel';
import { formatClock } from '../components/TimerDisplay';
import { TokenIcon } from '../components/TokenIcon';
import { GAMES } from '../data/games';
import { useSolo } from '../hooks/useCasino';
import { getLevel, LEVEL_TIME_MS, STORY_LEVELS } from '../shared/levels';
import { activeSoloQuests, levelQuestDef, rewardWithBonus, SOLO_QUESTS } from '../shared/quests';
import { computeEffects } from '../shared/upgrades';
import { formatCoins, formatCompact } from '../systems/EconomySystem';

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Späte Runde';
  if (h < 12) return 'Guten Morgen';
  if (h < 18) return 'Willkommen zurück';
  return 'Guten Abend';
}

interface Props {
  onStartSolo: () => void;
  onShop: () => void;
  onCoop: () => void;
}

export function MainMenu({ onStartSolo, onShop, onCoop }: Props) {
  const solo = useSolo();
  const profile = solo.getProfile();
  const level = getLevel(profile.levelIndex);
  const fx = computeEffects(profile.upgrades, profile.stock);
  const paused = profile.run?.status === 'running';
  const timeLimit = paused ? profile.run!.timeLimitMs - profile.run!.elapsedMs : LEVEL_TIME_MS + fx.bonusTimeMs;
  const start = paused ? profile.run!.balance : Math.floor(level.startCapital * (1 + fx.startBonusPct / 100));
  const { stats } = profile;

  const questRows = [
    { def: levelQuestDef(profile.levelIndex, level.name), state: undefined, reward: rewardWithBonus(levelQuestDef(profile.levelIndex, level.name).reward + fx.levelBonusTokens, fx.questTokenPct) },
    ...activeSoloQuests(profile.quests, profile.highestLevelIndex).map((def) => ({ def, state: profile.quests[def.id], reward: rewardWithBonus(def.reward, fx.questTokenPct) })),
  ];
  const doneCount = SOLO_QUESTS.filter((d) => profile.quests[d.id]?.done).length;
  const ladder = Array.from({ length: Math.max(STORY_LEVELS, profile.highestLevelIndex + 2) }, (_, i) => getLevel(i));

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 pt-8 sm:px-6 sm:pt-10">
      <p className="text-sm uppercase tracking-[0.25em] text-muted">{greeting()}</p>
      <h1 className="mt-1 font-display text-4xl font-black text-gold-gradient sm:text-5xl">Wähle deinen Run</h1>

      {/* Mode selection */}
      <section className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="gold-border relative overflow-hidden rounded-[28px] p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl" style={{ background: 'var(--level-accent)' }} />
          <div className="relative flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-gold">
            <User size={14} /> Singleplayer
          </div>
          <div className="relative mt-4 flex flex-wrap items-center gap-5">
            <LevelBadge level={level} size={80} />
            <div>
              <h2 className="font-display text-4xl font-black tracking-wide" style={{ color: 'var(--level-accent)' }}>
                {level.name}
              </h2>
              <p className="mt-1 text-sm text-muted">
                Level {level.id} · {level.theme.tier} · {level.difficulty} · Mindesteinsatz <span className="font-mono text-text">{formatCoins(level.minBet)}</span>
              </p>
            </div>
          </div>
          <p className="relative mt-4 max-w-xl text-[15px] text-text/85">{level.challenge}</p>
          <div className="relative mt-5 grid grid-cols-3 gap-2.5">
            {[
              { label: paused ? 'Kontostand' : 'Startkapital', value: formatCoins(start) },
              { label: 'Ziel', value: formatCoins(level.target) },
              { label: paused ? 'Restzeit' : 'Zeitlimit', value: formatClock(timeLimit), icon: true },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-line bg-black/30 px-4 py-3">
                <div className="text-[11px] uppercase tracking-[0.16em] text-faint">{s.label}</div>
                <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xl font-bold text-text">
                  {s.icon && <Clock size={16} className="text-gold" />}
                  {s.value}
                </div>
              </div>
            ))}
          </div>
          <div className="relative mt-5">
            <HardcoreToggle
              on={profile.hardcore}
              onChange={(v) => solo.setHardcore(v)}
              disabled={paused}
              disabledReason="Während eines laufenden Levels nicht änderbar."
              best={profile.hardcoreBest}
            />
          </div>
          <div className="relative mt-5 flex flex-wrap gap-3">
            <Button variant="gold" size="lg" onClick={onStartSolo}>
              <Play size={18} /> {paused ? 'Level fortsetzen' : 'Level starten'}
            </Button>
            <Button size="lg" onClick={onShop} disabled={paused}>
              <ShoppingBag size={18} /> Upgrade-Shop
            </Button>
          </div>
          <p className="relative mt-3 text-xs text-faint">
            {paused ? 'Pausiert – die Zeit läuft weiter, sobald du das Casino betrittst.' : 'Die Uhr startet mit dem Level und pausiert im Menü und im Shop.'}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06 }}
          className="relative flex flex-col overflow-hidden rounded-[28px] border border-[#5ee1ff]/25 bg-[linear-gradient(160deg,rgb(94_225_255/0.08),rgb(10_9_15/0.6))] p-6 sm:p-8"
        >
          <div className="pointer-events-none absolute -bottom-20 -right-16 h-64 w-64 rounded-full bg-[#5ee1ff] opacity-15 blur-3xl" />
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-[#5ee1ff]">
            <Users size={14} /> Multiplayer · Koop
          </div>
          <h2 className="mt-4 font-display text-3xl font-black text-text">Gemeinsam ans Ziel</h2>
          <ul className="mt-4 space-y-2 text-sm text-muted">
            {['Zwei Spieler, ein gemeinsamer Kontostand', 'Spielt gleichzeitig verschiedene Games', 'Gemeinsame Quests & Upgrade-Shop', 'Raum erstellen und Code an einen Freund senden'].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <Swords size={14} className="text-[#5ee1ff]" /> {t}
              </li>
            ))}
          </ul>
          <div className="mt-auto pt-6">
            <Button size="lg" className="w-full !border-[#5ee1ff]/50 !text-[#c9f6ff]" onClick={onCoop}>
              <Users size={18} /> Koop-Lobby öffnen
            </Button>
          </div>
        </motion.div>
      </section>

      {/* Quests + ladder */}
      <section className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <QuestPanel
          title={`Quests · ${doneCount}/${SOLO_QUESTS.length} erledigt`}
          rows={questRows}
          footer={
            <div className="mt-4 flex items-center justify-between rounded-2xl border border-[#a67cff]/30 bg-[#a67cff]/[0.06] px-4 py-3 text-sm">
              <span className="text-muted">Tokens gibt es nur für Quests – gib sie im Upgrade-Shop aus.</span>
              <span className="flex items-center gap-1.5 font-mono text-lg font-bold text-[#e9dcff]">
                {profile.tokens} <TokenIcon size={18} />
              </span>
            </div>
          }
        />
        <div className="flex flex-col gap-5">
          <div className="panel rounded-[28px] p-5">
            <h2 className="mb-4 text-xs uppercase tracking-[0.2em] text-muted">Aufstieg</h2>
            <ol className="flex flex-col-reverse gap-1.5">
              {ladder.map((l) => {
                const done = l.index < profile.levelIndex;
                const current = l.index === profile.levelIndex;
                return (
                  <li key={l.index} className={`flex items-center gap-3 rounded-xl px-3 py-1.5 ${current ? 'neon-glow bg-white/[0.04]' : ''}`}>
                    <div className={l.index > profile.highestLevelIndex ? 'opacity-35 grayscale' : ''}>
                      <LevelBadge level={l} size={30} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className={`text-sm font-bold ${l.index <= profile.highestLevelIndex ? 'text-text' : 'text-faint'}`}>{l.name}</div>
                      <div className="font-mono text-[11px] text-faint">
                        {formatCompact(l.startCapital)} → {formatCompact(l.target)}
                      </div>
                    </div>
                    {done ? <Check size={16} className="text-win" /> : current ? <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--level-accent)' }}>Aktiv</span> : <Lock size={14} className="text-faint" />}
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="panel grid grid-cols-2 gap-3 rounded-[28px] p-5">
            {[
              { label: 'Level geschafft', value: stats.levelsCleared },
              { label: 'Gescheitert', value: stats.levelsFailed },
              { label: 'Runden', value: formatCompact(stats.rounds) },
              { label: 'Größter Gewinn', value: formatCompact(stats.biggestWin) },
            ].map((s) => (
              <div key={s.label}>
                <div className="text-[11px] uppercase tracking-[0.16em] text-faint">{s.label}</div>
                <div className="font-mono text-lg font-bold">{s.value}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Games overview */}
      <section className="mt-12">
        <h2 className="font-display text-3xl font-bold text-gold-gradient">Spieltische</h2>
        <p className="mb-5 mt-1 text-sm text-muted">Neue Spiele schaltest du durch Level-Aufstiege frei. Spielen kannst du sie während eines Levels.</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {GAMES.map((g, i) => (
            <GameCard key={g.id} game={g} index={i} compact locked={g.unlockLevel > profile.highestLevelIndex} />
          ))}
        </div>
      </section>

      <footer className="mt-16 text-center text-xs text-faint">
        Escape the Matrix Simulator · Reines Unterhaltungsspiel mit virtueller Währung — kein Echtgeld, keine Käufe, keine Auszahlungen.
      </footer>
    </div>
  );
}

import { motion } from 'framer-motion';
import { BarChart3, CalendarDays, Check, ChevronRight, Clock, Dices, Lock, Mountain, Play, ScrollText, ShoppingBag, Users, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../components/Button';
import { Figure } from '../components/CosmeticsPanel';
import { GameCard } from '../components/GameCard';
import { LevelBadge } from '../components/LevelBadge';
import { PillChoice } from '../components/PillChoice';
import { QuestPanel } from '../components/QuestPanel';
import { formatClock } from '../components/TimerDisplay';
import { TokenIcon } from '../components/TokenIcon';
import { GAMES } from '../data/games';
import { useSolo } from '../hooks/useCasino';
import { ACHIEVEMENTS } from '../shared/achievements';
import { getSkin, titleText } from '../shared/cosmetics';
import { getLevel, LEVEL_TIME_MS, STORY_LEVELS } from '../shared/levels';
import { activeSoloQuests, levelQuestDef, rewardWithBonus, SOLO_QUESTS, tokenPct } from '../shared/quests';
import { computeEffects } from '../shared/upgrades';
import { formatCoins, formatCompact } from '../systems/EconomySystem';
import { sfx } from '../systems/SoundSystem';

interface Props {
  onStartSolo: () => void;
  onShop: () => void;
  onCoop: () => void;
  onDaily: () => void;
  onCollection: () => void;
}

type Tab = 'quests' | 'ladder' | 'games' | 'stats';
const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'quests', label: 'Quests', icon: ScrollText },
  { id: 'ladder', label: 'Aufstieg', icon: Mountain },
  { id: 'games', label: 'Spiele', icon: Dices },
  { id: 'stats', label: 'Statistik', icon: BarChart3 },
];
const TAB_KEY = 'escape-matrix:menu-tab';

function readTab(): Tab {
  try {
    const t = sessionStorage.getItem(TAB_KEY);
    if (TABS.some((x) => x.id === t)) return t as Tab;
  } catch {
    /* ignore */
  }
  return 'quests';
}

export function MainMenu({ onStartSolo, onShop, onCoop, onDaily, onCollection }: Props) {
  const solo = useSolo();
  const profile = solo.getProfile();
  const level = getLevel(profile.levelIndex);
  const fx = computeEffects(profile.upgrades, profile.stock);
  const paused = profile.run?.status === 'running';
  const timeLimit = paused ? profile.run!.timeLimitMs - profile.run!.elapsedMs : LEVEL_TIME_MS + fx.bonusTimeMs;
  const start = paused ? profile.run!.balance : Math.floor(level.startCapital * (1 + fx.startBonusPct / 100));
  const [tab, setTabState] = useState<Tab>(readTab);
  const setTab = (t: Tab) => {
    sfx.click();
    setTabState(t);
    try {
      sessionStorage.setItem(TAB_KEY, t);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-4 sm:px-6 sm:pt-10">
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:gap-5">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="gold-border relative overflow-hidden rounded-[28px] p-5 sm:p-8">
          <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl" style={{ background: 'var(--level-accent)' }} />
          <div className="relative flex items-center gap-4 sm:gap-5">
            <LevelBadge level={level} size={64} />
            <div className="min-w-0">
              <h1 className="truncate font-display text-3xl font-black tracking-wide sm:text-4xl" style={{ color: 'var(--level-accent)' }}>
                {level.name}
              </h1>
              <p className="mt-0.5 text-sm text-muted">
                Level {level.id} · {level.difficulty} · ab <span className="font-mono text-text">{formatCoins(level.minBet)}</span> Einsatz
              </p>
            </div>
          </div>
          <p className="relative mt-4 max-w-xl text-[15px] text-text/85">{level.challenge}</p>
          <dl className="relative mt-4 grid grid-cols-3 gap-2 sm:gap-2.5">
            {[
              { label: paused ? 'Kontostand' : 'Startkapital', value: formatCoins(start) },
              { label: 'Ziel', value: formatCoins(level.target) },
              { label: paused ? 'Restzeit' : 'Zeitlimit', value: formatClock(timeLimit), icon: true },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-line bg-black/30 px-3 py-2.5 sm:px-4 sm:py-3">
                <dt className="text-xs text-muted">{s.label}</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-mono text-base font-bold text-text sm:text-xl">
                  {s.icon && <Clock size={15} className="text-gold max-sm:hidden" />}
                  {s.value}
                </dd>
              </div>
            ))}
          </dl>
          <div className="relative mt-5 flex gap-3">
            <Button variant="gold" size="lg" className="flex-1 sm:flex-none" onClick={onStartSolo}>
              <Play size={18} /> {paused ? 'Level fortsetzen' : 'Level starten'}
            </Button>
            <Button size="lg" onClick={onShop} disabled={paused} aria-label="Upgrade-Shop" title={paused ? 'Der Shop öffnet zwischen den Levels' : undefined}>
              <ShoppingBag size={18} /> <span className="max-sm:hidden">Upgrade-Shop</span>
            </Button>
          </div>
          <p className="relative mt-3 text-xs text-muted">
            {paused ? 'Pausiert – die Zeit läuft weiter, sobald du das Casino betrittst.' : 'Die Uhr startet mit dem Level und pausiert im Menü und im Shop.'}
          </p>
          <div className="relative mt-4">
            <PillChoice
              red={profile.hardcore}
              levelIndex={profile.levelIndex}
              onChange={(v) => solo.setHardcore(v)}
              disabled={paused}
              best={profile.hardcoreBest}
            />
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }} className="flex flex-col gap-4 lg:gap-5">
          <div className="relative flex shrink-0 grow flex-col overflow-hidden rounded-[28px] border border-[#5ee1ff]/25 bg-[linear-gradient(160deg,rgb(94_225_255/0.08),rgb(10_9_15/0.6))] p-5 sm:p-7">
            <CoopCard onCoop={onCoop} />
          </div>
          <div className="relative flex shrink-0 grow flex-col overflow-hidden rounded-[28px] border border-[#3dff8b]/25 bg-[linear-gradient(160deg,rgb(61_255_139/0.07),rgb(10_9_15/0.6))] p-5 sm:p-7">
            <h2 className="font-display text-2xl font-black text-text">Tages-Challenge</h2>
            <p className="mt-2 text-sm text-muted">Ein Level, ein Versuch, für alle derselbe Zufall. Wie weit kommst du in der Rangliste?</p>
            <div className="mt-auto pt-4">
              <Button size="lg" className="w-full !border-[#3dff8b]/40 !text-[#c4ffd9]" onClick={onDaily}>
                <CalendarDays size={18} /> Challenge von heute
              </Button>
            </div>
          </div>
        </motion.div>
      </section>

      <button onClick={onCollection} className="panel mt-4 flex w-full items-center gap-4 rounded-[24px] px-5 py-3 text-left transition hover:border-gold/40 lg:mt-5">
        <Figure skin={getSkin(profile.look.skin)} size={52} />
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-bold">Erfolge und Aussehen</span>
          <span className="block text-sm text-muted">
            {ACHIEVEMENTS.filter((a) => profile.achievements[a.id]?.done).length} von {ACHIEVEMENTS.length} Erfolgen
            {titleText(profile.look.title) && ` · ${titleText(profile.look.title)}`}
          </span>
        </span>
        <ChevronRight size={20} className="shrink-0 text-muted" />
      </button>

      <div className="mt-6 sm:mt-8">
        <div role="tablist" aria-label="Übersicht" className="grid grid-cols-4 gap-1 rounded-2xl border border-line bg-black/30 p-1 sm:inline-grid">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="menu-panel"
              onClick={() => setTab(t.id)}
              className={`flex h-11 items-center justify-center gap-2 rounded-xl px-1 text-[13px] font-semibold transition sm:px-5 sm:text-sm ${
                tab === t.id ? 'bg-gold/15 text-gold-bright' : 'text-muted hover:text-text'
              }`}
            >
              <t.icon size={16} className="max-sm:hidden" /> {t.label}
            </button>
          ))}
        </div>
        <div id="menu-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-4">
          {tab === 'quests' && <QuestsTab />}
          {tab === 'ladder' && <LadderTab />}
          {tab === 'games' && <GamesTab />}
          {tab === 'stats' && <StatsTab />}
        </div>
      </div>

      <footer className="mt-16 text-center text-xs text-muted">
        Escape the Matrix Simulator · Reines Unterhaltungsspiel mit virtueller Währung — kein Echtgeld, keine Käufe, keine Auszahlungen.
      </footer>
    </div>
  );
}

function CoopCard({ onCoop }: { onCoop: () => void }) {
  return (
    <>
      <div className="pointer-events-none absolute -bottom-20 -right-16 h-64 w-64 rounded-full bg-[#5ee1ff] opacity-15 blur-3xl" />
      <h2 className="font-display text-2xl font-black text-text">Gemeinsam ans Ziel</h2>
      <p className="mt-2 text-sm text-muted max-sm:hidden">
        Zu zweit bis zu viert mit einem gemeinsamen Konto. Raum erstellen, Link verschicken, loslegen.
      </p>
      <div className="mt-auto pt-4 sm:pt-6">
        <Button size="lg" className="w-full !border-[#5ee1ff]/50 !text-[#c9f6ff]" onClick={onCoop}>
          <Users size={18} /> Koop spielen
        </Button>
      </div>
    </>
  );
}

function QuestsTab() {
  const profile = useSolo().getProfile();
  const level = getLevel(profile.levelIndex);
  const fx = computeEffects(profile.upgrades, profile.stock);
  const lq = levelQuestDef(profile.levelIndex, level.name);
  const rows = [
    { def: lq, state: undefined, reward: rewardWithBonus(lq.reward + fx.levelBonusTokens, tokenPct(fx, profile.hardcore)) },
    ...activeSoloQuests(profile.quests, profile.highestLevelIndex).map((def) => ({ def, state: profile.quests[def.id], reward: rewardWithBonus(def.reward, tokenPct(fx, profile.hardcore)) })),
  ];
  const done = SOLO_QUESTS.filter((d) => profile.quests[d.id]?.done).length;
  return (
    <QuestPanel
      title={`${done} von ${SOLO_QUESTS.length} Quests erledigt`}
      rows={rows}
      footer={
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#a67cff]/30 bg-[#a67cff]/[0.06] px-4 py-3 text-sm">
          <span className="text-muted">Tokens gibt es nur für Quests – gib sie im Upgrade-Shop aus.</span>
          <span className="flex items-center gap-1.5 font-mono text-lg font-bold text-[#e9dcff]">
            {profile.tokens} <TokenIcon size={18} />
          </span>
        </div>
      }
    />
  );
}

function LadderTab() {
  const profile = useSolo().getProfile();
  const ladder = Array.from({ length: Math.max(STORY_LEVELS, profile.highestLevelIndex + 2) }, (_, i) => getLevel(i));
  return (
    <ol className="panel flex flex-col gap-1.5 rounded-[28px] p-4 sm:p-5">
      {ladder.map((l) => {
        const done = l.index < profile.levelIndex;
        const current = l.index === profile.levelIndex;
        return (
          <li key={l.index} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${current ? 'neon-glow bg-white/[0.04]' : ''}`}>
            <div className={l.index > profile.highestLevelIndex ? 'opacity-35 grayscale' : ''}>
              <LevelBadge level={l} size={34} />
            </div>
            <div className="min-w-0 flex-1">
              <div className={`font-bold ${l.index <= profile.highestLevelIndex ? 'text-text' : 'text-muted'}`}>{l.name}</div>
              <div className="font-mono text-xs text-muted">
                {formatCompact(l.startCapital)} → {formatCompact(l.target)}
              </div>
            </div>
            {done ? (
              <Check size={16} className="text-win" aria-label="Geschafft" />
            ) : current ? (
              <span className="text-xs font-bold" style={{ color: 'var(--level-accent)' }}>
                Aktiv
              </span>
            ) : (
              <Lock size={14} className="text-muted" aria-label="Gesperrt" />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function GamesTab() {
  const profile = useSolo().getProfile();
  return (
    <>
      <p className="mb-4 text-sm text-muted">Neue Spiele schaltest du durch Level-Aufstiege frei. Spielen kannst du sie während eines Levels.</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {GAMES.map((g, i) => (
          <GameCard key={g.id} game={g} index={i} compact locked={g.unlockLevel > profile.highestLevelIndex} />
        ))}
      </div>
    </>
  );
}

function StatsTab() {
  const { stats, tokensEarned, hardcoreBest } = useSolo().getProfile();
  return (
    <dl className="panel grid grid-cols-2 gap-x-4 gap-y-5 rounded-[28px] p-5 sm:grid-cols-4 sm:p-7">
      {[
        { label: 'Level geschafft', value: stats.levelsCleared },
        { label: 'Gescheitert', value: stats.levelsFailed },
        { label: 'Runden gespielt', value: formatCompact(stats.rounds) },
        { label: 'Größter Gewinn', value: formatCompact(stats.biggestWin) },
        { label: 'Insgesamt gesetzt', value: formatCompact(stats.wagered) },
        { label: 'Ausgezahlt', value: formatCompact(stats.returned) },
        { label: 'Tokens verdient', value: formatCompact(tokensEarned) },
        { label: 'Rekord rote Pille', value: hardcoreBest > 0 ? `Level ${hardcoreBest}` : '–' },
      ].map((s) => (
        <div key={s.label}>
          <dt className="text-sm text-muted">{s.label}</dt>
          <dd className="font-mono text-xl font-bold">{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}

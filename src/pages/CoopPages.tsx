import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Check, Copy, Crown, Link2, Loader2, LogOut, Users, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../components/Button';
import { PillChoice } from '../components/PillChoice';
import { PlayersPanel } from '../components/PlayersPanel';
import { QuestPanel } from '../components/QuestPanel';
import { TokenIcon } from '../components/TokenIcon';
import { UpgradeShop } from '../components/UpgradeShop';
import { useRemote, useRoom } from '../hooks/useCasino';
import { savedPlayerName } from '../session/RemoteSession';
import { getLevel } from '../shared/levels';
import { COOP_QUESTS, levelQuestDef, rewardWithBonus, tokenPct } from '../shared/quests';
import { computeEffects } from '../shared/upgrades';
import { formatCoins } from '../systems/EconomySystem';
import { ShopHero } from './SoloShop';

function ErrorBar() {
  const remote = useRemote();
  if (!remote.error) return null;
  return (
    <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-lose/40 bg-lose/10 px-4 py-3 text-sm text-lose">
      {remote.error}
      <button onClick={() => remote.clearError()} aria-label="Schließen">
        <X size={16} />
      </button>
    </div>
  );
}

/** Create or join a room. */
export function CoopLobby({ onBack }: { onBack: () => void }) {
  const remote = useRemote();
  const [name, setName] = useState(savedPlayerName());
  const [code, setCode] = useState('');
  const connecting = remote.status === 'connecting' || remote.status === 'reconnecting' || (!!remote.identity && !remote.room);

  return (
    <div className="mx-auto max-w-3xl px-4 pb-20 pt-6 sm:px-6">
      <button onClick={onBack} className="mb-6 flex items-center gap-2 rounded-xl border border-line bg-white/[0.03] py-2 pl-2.5 pr-4 text-sm font-semibold text-muted transition hover:border-gold/40 hover:text-gold-bright">
        <ArrowLeft size={18} /> Hauptmenü
      </button>
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-[#5ee1ff]">
        <Users size={14} /> Multiplayer · Koop
      </div>
      <h1 className="mt-2 font-display text-4xl font-black text-gold-gradient">Koop-Lobby</h1>
      <p className="mt-2 text-muted">Ein gemeinsamer Kontostand, ein gemeinsames Ziel, fünf Minuten pro Level. Alle Transaktionen laufen über den Server.</p>
      <div className="mt-6">
        <ErrorBar />
      </div>
      <div className="panel rounded-[28px] p-6">
        <label className="text-xs uppercase tracking-[0.18em] text-muted" htmlFor="pname">
          Dein Name
        </label>
        <input
          id="pname"
          value={name}
          maxLength={16}
          onChange={(e) => setName(e.target.value)}
          placeholder="z. B. Lucky Luke"
          className="mt-2 h-12 w-full rounded-xl border border-line bg-black/40 px-4 text-lg font-semibold outline-none focus:border-gold/50"
        />
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-gold/25 bg-gold/[0.04] p-5">
            <div className="font-display text-xl font-bold">Raum erstellen</div>
            <p className="mt-1 text-sm text-muted">Du bekommst einen Einladungscode für deinen Freund.</p>
            <Button variant="gold" className="mt-4 w-full" onClick={() => remote.create(name)} disabled={connecting}>
              {connecting ? <Loader2 size={16} className="animate-spin" /> : <Crown size={16} />} Raum erstellen
            </Button>
          </div>
          <div className="rounded-2xl border border-[#5ee1ff]/25 bg-[#5ee1ff]/[0.04] p-5">
            <div className="font-display text-xl font-bold">Raum beitreten</div>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              onKeyDown={(e) => e.key === 'Enter' && code.length === 5 && remote.join(code, name)}
              maxLength={5}
              placeholder="CODE"
              aria-label="Einladungscode"
              className="mt-3 h-11 w-full rounded-xl border border-line bg-black/40 px-4 text-center font-mono text-xl font-bold tracking-[0.4em] outline-none focus:border-[#5ee1ff]/60"
            />
            <Button className="mt-3 w-full !border-[#5ee1ff]/50" onClick={() => remote.join(code, name)} disabled={connecting || code.length !== 5}>
              <Link2 size={16} /> Beitreten
            </Button>
          </div>
        </div>
        {remote.status === 'reconnecting' && <p className="mt-4 text-center text-sm text-muted">Verbindung zum Server wird hergestellt …</p>}
      </div>
    </div>
  );
}

function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      /* clipboard blocked: code is visible anyway */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button onClick={() => void copy()} className="group flex items-center gap-3 rounded-2xl border border-gold/40 bg-black/40 px-5 py-3 transition hover:border-gold">
      <span className="font-mono text-3xl font-bold tracking-[0.2em] sm:text-4xl sm:tracking-[0.35em] text-gold-bright">{code}</span>
      <span className="flex items-center gap-1 text-sm text-muted group-hover:text-gold-bright">
        {copied ? <Check size={16} className="text-win" /> : <Copy size={16} />} {copied ? 'Kopiert' : 'Kopieren'}
      </span>
    </button>
  );
}

function ReadyBar({ label, minPlayers }: { label: string; minPlayers: number }) {
  const remote = useRemote();
  const room = useRoom();
  const me = room.players.find((p) => p.id === remote.identity?.playerId);
  const enough = room.players.filter((p) => p.connected).length >= minPlayers;
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <Button variant={me?.ready ? 'success' : 'gold'} size="lg" onClick={() => remote.setReady(!me?.ready)} disabled={!enough}>
        {me?.ready ? <Check size={18} /> : null} {me?.ready ? 'Bereit – warte auf Partner' : label}
      </Button>
      <div className="flex gap-2">
        {room.players.map((p) => (
          <span key={p.id} className={`rounded-full border px-3 py-1 text-xs font-bold ${p.ready ? 'border-win/50 text-win' : 'border-line text-faint'}`}>
            {p.name} {p.ready ? '✓' : '…'}
          </span>
        ))}
      </div>
      {!enough && <span className="w-full text-center text-sm text-faint">Warte, bis dein Partner beigetreten ist.</span>}
    </div>
  );
}

function coopQuestRows(room: ReturnType<typeof useRoom>) {
  const fx = computeEffects(room.upgrades);
  const lq = levelQuestDef(room.levelIndex, getLevel(room.levelIndex).name);
  return [
    { def: lq, reward: rewardWithBonus(lq.reward + fx.levelBonusTokens, tokenPct(fx, room.hardcore)) },
    ...COOP_QUESTS.map((def) => ({ def, state: room.quests[def.id], reward: rewardWithBonus(def.reward, tokenPct(fx, room.hardcore)) })),
  ];
}

/** Waiting room before the first level. */
export function CoopRoom({ onLeave }: { onLeave: () => void }) {
  const remote = useRemote();
  const room = useRoom();
  const level = getLevel(room.levelIndex);
  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-6 sm:px-6">
      <button onClick={onLeave} className="mb-6 flex items-center gap-2 rounded-xl border border-line bg-white/[0.03] py-2 pl-2.5 pr-4 text-sm font-semibold text-muted transition hover:border-lose/40 hover:text-lose">
        <LogOut size={17} /> Raum verlassen
      </button>
      <ErrorBar />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="gold-border rounded-[28px] p-6 sm:p-8">
          <div className="text-xs font-bold uppercase tracking-[0.25em] text-[#5ee1ff]">Einladungscode</div>
          <div className="mt-3">
            <CopyCode code={room.code} />
          </div>
          <p className="mt-3 text-sm text-muted">Schick deinem Freund diesen Code. Er öffnet das Spiel, wählt „Koop-Lobby“ und tritt mit dem Code bei.</p>
          <div className="mt-6 rounded-2xl border border-line bg-black/30 p-4">
            <div className="text-sm text-muted">Gemeinsamer Run startet mit</div>
            <div className="mt-1 font-display text-2xl font-bold" style={{ color: level.theme.accent }}>
              Level {level.id} · {level.name}
            </div>
            <div className="mt-1 font-mono text-sm text-muted">
              {formatCoins(level.startCapital)} → {formatCoins(level.target)} Coins · 5:00 Minuten
            </div>
          </div>
          <div className="mt-4">
            <PillChoice coop red={room.hardcore} levelIndex={room.levelIndex} onChange={(v) => remote.setHardcore(v)} best={room.hardcoreBest} />
          </div>
          <div className="mt-6">
            <ReadyBar label="Gemeinsamen Run starten" minPlayers={2} />
          </div>
        </motion.div>
        <div className="flex flex-col gap-4">
          <PlayersPanel />
          <QuestPanel title="Gemeinsame Quests" rows={coopQuestRows(room).slice(0, 4)} />
        </div>
      </div>
    </div>
  );
}

/** Shared shop between levels: purchases need both players' approval, cost is split. */
export function CoopShop({ onLeave }: { onLeave: () => void }) {
  const remote = useRemote();
  const room = useRoom();
  const meId = remote.identity?.playerId;
  const fx = computeEffects(room.upgrades, room.stock);
  const prop = room.proposal;
  const proposer = room.players.find((p) => p.id === prop?.by);
  const two = room.players.length >= 2;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-6">
      <button onClick={onLeave} className="mb-5 flex items-center gap-2 rounded-xl border border-line bg-white/[0.03] py-2 pl-2.5 pr-4 text-sm font-semibold text-muted transition hover:border-lose/40 hover:text-lose">
        <LogOut size={17} /> Raum verlassen
      </button>
      <ErrorBar />
      <ShopHero
        levelIndex={room.levelIndex}
        effects={fx}
        tokens={
          <div className="flex flex-wrap gap-2">
            {room.players.map((p) => (
              <div key={p.id} className="rounded-2xl border border-[#a67cff]/40 bg-[#a67cff]/10 px-4 py-2.5">
                <div className="text-[11px] uppercase tracking-[0.16em] text-[#c7b0ff]">
                  {p.name}
                  {p.id === meId ? ' (du)' : ''}
                </div>
                <div className="flex items-center gap-1.5 font-mono text-2xl font-bold text-[#f3ecff]">
                  {p.tokens} <TokenIcon size={20} />
                </div>
              </div>
            ))}
          </div>
        }
      />
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <UpgradeShop
          owned={room.upgrades}
          stock={room.stock}
          levelIndex={room.levelIndex}
          header={
            <AnimatePresence>
              {prop && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/50 bg-gold/10 p-4"
                >
                  <div className="text-sm">
                    <span className="font-semibold text-gold-bright">{proposer?.name ?? 'Partner'}</span> möchte <span className="font-semibold">{prop.name}</span> für{' '}
                    <span className="font-mono">{prop.cost}</span> Tokens kaufen (je {Math.ceil(prop.cost / 2)} / {Math.floor(prop.cost / 2)}).
                  </div>
                  {prop.by === meId ? (
                    <div className="flex items-center gap-2">
                      <span className="flex items-center gap-1 text-sm text-muted">
                        <Loader2 size={14} className="animate-spin" /> Warte auf Zustimmung
                      </span>
                      <Button size="sm" onClick={() => remote.respond(false)}>
                        Zurückziehen
                      </Button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Button size="sm" variant="success" onClick={() => remote.respond(true)}>
                        <Check size={14} /> Zustimmen
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => remote.respond(false)}>
                        <X size={14} /> Ablehnen
                      </Button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          }
          action={(info) => {
            const share = Math.ceil(info.cost / 2);
            const affordable = room.players.every((p) => p.tokens >= share);
            return {
              label: 'Vorschlagen',
              onClick: () => remote.propose(info.key),
              disabled: !two || !!prop || !affordable,
            };
          }}
        />
        <div className="flex flex-col gap-4">
          <PillChoice coop red={room.hardcore} levelIndex={room.levelIndex} onChange={(v) => remote.setHardcore(v)} best={room.hardcoreBest} />
          <PlayersPanel />
          <QuestPanel title="Gemeinsame Quests" rows={coopQuestRows(room)} />
        </div>
      </div>
      <div className="sticky bottom-4 z-30 mt-8 flex justify-center">
        <div className="rounded-3xl border border-line bg-ink/90 p-3 shadow-[0_20px_50px_-10px_rgb(0_0_0/0.9)] backdrop-blur">
          <ReadyBar label={`Bereit für Level ${room.levelIndex + 1}`} minPlayers={1} />
        </div>
      </div>
    </div>
  );
}

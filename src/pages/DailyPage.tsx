import { motion } from 'framer-motion';
import { ArrowLeft, Clock, Flag, Info, Loader2, Play, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { formatClock } from '../components/TimerDisplay';
import { useRemote, useRoom } from '../hooks/useCasino';
import { savedPlayerName } from '../session/RemoteSession';
import type { DailyBoard, DailyEntry } from '../shared/daily';
import { getLevel } from '../shared/levels';
import { formatCoins } from '../systems/EconomySystem';
import { ErrorBar } from './CoopPages';

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Daily challenge: today's numbers, start button and leaderboard. */
export function DailyPage({ onBack }: { onBack: () => void }) {
  const remote = useRemote();
  const [name, setName] = useState(savedPlayerName());
  const [slow, setSlow] = useState(false);
  const board = remote.board;

  // Whether the scored attempt is still open depends on the name → ask again when it changes.
  useEffect(() => {
    const t = window.setTimeout(() => remote.loadBoard(name.trim()), board ? 400 : 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), 4000);
    return () => {
      window.clearTimeout(t);
      remote.release();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const starting = !!remote.identity && !remote.room;
  const ready = !!board && name.trim().length > 0 && !starting;

  return (
    <div className="mx-auto max-w-5xl px-4 pb-20 pt-4 sm:px-6 sm:pt-6">
      <button onClick={onBack} className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-white/[0.03] py-2 pl-2.5 pr-4 text-sm font-semibold text-muted transition hover:border-gold/40 hover:text-gold-bright sm:mb-6">
        <ArrowLeft size={18} /> Hauptmenü
      </button>
      <h1 className="font-display text-3xl font-black text-gold-gradient sm:text-4xl">Tages-Challenge</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted sm:text-base">Jeden Tag ein Level mit festen Werten. Alle bekommen dieselben Karten, Würfe und Glitches, es zählt nur, was du daraus machst.</p>
      <div className="mt-4">
        <ErrorBar />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-5">
        <section className="gold-border self-start rounded-[28px] p-5 sm:p-7">
          {board ? <Conditions board={board} /> : <Waiting slow={slow} failed={!!remote.error} onRetry={() => remote.loadBoard(name.trim())} />}
          <label htmlFor="dname" className="mt-5 block text-sm text-muted">
            Name für die Rangliste
          </label>
          <input
            id="dname"
            value={name}
            maxLength={16}
            autoComplete="nickname"
            onChange={(e) => setName(e.target.value)}
            placeholder="Name eingeben"
            className="mt-1.5 h-12 w-full rounded-xl border border-line bg-black/40 px-4 text-lg font-semibold outline-none focus:border-gold/50"
          />
          <Button variant="gold" size="lg" className="mt-4 w-full" disabled={!ready} onClick={() => remote.startDaily(name.trim())}>
            {starting ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} />} {board?.used ? 'Außer Konkurrenz spielen' : 'Challenge starten'}
          </Button>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            {board?.used
              ? 'Dein gewerteter Versuch für heute ist verbraucht. Weitere Versuche laufen mit anderem Zufall und kommen nicht in die Rangliste.'
              : 'Dein erster Versuch am Tag zählt, auch wenn du abbrichst. Die Zeit läuft durch, es gibt keine Pause.'}
          </p>
        </section>

        <section className="panel rounded-[28px] p-5 sm:p-7">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="font-display text-xl font-bold">Rangliste</h2>
            {board && <span className="text-sm text-muted">{board.total === 1 ? '1 Teilnehmer' : `${board.total} Teilnehmer`}</span>}
          </div>
          <BoardList board={board} name={name} />
          <p className="mt-4 flex gap-2 text-xs leading-relaxed text-muted">
            <Info size={14} className="mt-0.5 shrink-0" />
            Die Rangliste ist vorläufig: Sie liegt im Speicher des Spielservers und wird gelöscht, wenn er neu startet oder länger niemand spielt.
          </p>
        </section>
      </div>
    </div>
  );
}

function Waiting({ slow, failed, onRetry }: { slow: boolean; failed: boolean; onRetry: () => void }) {
  if (failed) return <Button onClick={onRetry}>Noch einmal verbinden</Button>;
  return (
    <div className="flex min-h-32 items-center gap-3 text-sm text-muted">
      <Loader2 size={18} className="shrink-0 animate-spin" /> {slow ? 'Der Spielserver wacht gerade auf, das kann bis zu einer Minute dauern …' : 'Challenge wird geladen …'}
    </div>
  );
}

function Conditions({ board: { def } }: { board: DailyBoard }) {
  const level = getLevel(def.levelIndex);
  const day = new Intl.DateTimeFormat('de-AT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${def.date}T12:00:00Z`));
  return (
    <>
      <div className="text-sm text-muted">{day}</div>
      <div className="mt-0.5 font-display text-2xl font-black" style={{ color: level.theme.accent }}>
        Level {level.id} · {level.name}
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2">
        {[
          { label: 'Start', value: formatCoins(def.startCapital) },
          { label: 'Ziel', value: formatCoins(def.target) },
          { label: 'Zeit', value: formatClock(def.timeLimitMs) },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-line bg-black/30 px-3 py-2.5">
            <dt className="text-xs text-muted">{s.label}</dt>
            <dd className="mt-0.5 font-mono text-base font-bold sm:text-lg">{s.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-muted">
        Mindesteinsatz {formatCoins(def.minBet)}, alle Spiele bis Level {level.id}, ohne Upgrades.
      </p>
    </>
  );
}

function BoardList({ board, name }: { board: DailyBoard | null; name: string }) {
  if (!board) return <div className="h-40" />;
  const own = board.own;
  return (
    <>
      {board.top.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">Heute war noch niemand dran. Hol dir Platz 1!</p>
      ) : (
        <ol className="space-y-1">
          {board.top.map((e, i) => (
            <Row key={e.name} rank={i + 1} entry={e} me={sameName(e.name, name)} />
          ))}
        </ol>
      )}
      {own && own.rank > board.top.length && (
        <ol className="mt-2 border-t border-line pt-2">
          <Row rank={own.rank} entry={own.entry} me />
        </ol>
      )}
      <p className="mt-3 text-xs text-muted">Wer das Ziel erreicht, steht vorn, die schnellste Zeit zuerst. Danach zählt der Kontostand.</p>
    </>
  );
}

const MEDAL = ['#ffd97a', '#d7dde6', '#d9996a'];

function Row({ rank, entry, me }: { rank: number; entry: DailyEntry; me: boolean }) {
  return (
    <li className={`flex items-center gap-3 rounded-xl px-3 py-2 ${me ? 'border border-gold/50 bg-gold/10' : 'bg-white/[0.025]'}`}>
      <span className="w-7 shrink-0 text-right font-mono text-sm font-bold" style={{ color: MEDAL[rank - 1] ?? '#9d94a8' }}>
        {rank}
      </span>
      <span className="min-w-0 flex-1 truncate font-semibold">{entry.name}</span>
      <span className={`flex items-center gap-1 font-mono text-sm ${entry.won ? 'text-win' : 'text-text'}`}>
        {entry.won && <Flag size={12} aria-label="Ziel erreicht" />}
        {formatCoins(entry.balance)}
      </span>
      <span className="flex w-14 shrink-0 items-center justify-end gap-1 font-mono text-xs text-muted">
        <Clock size={11} /> {formatClock(entry.timeMs)}
      </span>
    </li>
  );
}

/** Shown on top of the casino when the attempt is over. */
export function DailyResult({ onDone }: { onDone: () => void }) {
  const remote = useRemote();
  const room = useRoom();
  const s = room.summary;
  if (!s || !room.daily) return null;
  const me = room.players[0]?.name ?? '';
  const ranked = room.daily.ranked;
  const board = remote.board;
  const rank = ranked ? board?.own?.rank : undefined;
  return (
    <motion.div className="fixed inset-0 z-[60] flex overflow-y-auto bg-black/88 p-4 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-modal="true" aria-label="Ergebnis der Tages-Challenge">
      <motion.div initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} className="gold-border m-auto w-full max-w-lg rounded-[28px] p-5 sm:p-8">
        <div className="flex items-center gap-4">
          {s.won ? <Trophy size={48} className="shrink-0 text-gold-bright" /> : <Clock size={44} className="shrink-0 text-muted" />}
          <div>
            <h2 className="font-display text-2xl font-black text-gold-gradient sm:text-3xl">{s.won ? 'Ziel erreicht' : s.failReason === 'time' ? 'Zeit abgelaufen' : 'Pleite'}</h2>
            <p className="text-sm text-muted">
              {!ranked ? 'Außer Konkurrenz, dieser Versuch zählt nicht.' : rank ? `Platz ${rank} von ${board!.total}` : 'Platzierung wird berechnet …'}
            </p>
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-3 gap-2">
          {[
            { label: 'Kontostand', value: formatCoins(s.balance) },
            { label: 'Zeit', value: formatClock(s.timeUsedMs) },
            { label: 'Runden', value: String(s.rounds) },
          ].map((x) => (
            <div key={x.label} className="rounded-2xl border border-line bg-black/30 px-3 py-2.5">
              <dt className="text-xs text-muted">{x.label}</dt>
              <dd className="mt-0.5 font-mono text-base font-bold sm:text-lg">{x.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5 max-h-[40vh] overflow-y-auto">
          <BoardList board={board} name={ranked ? me : ''} />
        </div>
        <Button variant="gold" size="lg" className="mt-5 w-full" onClick={onDone}>
          Zur Rangliste
        </Button>
      </motion.div>
    </motion.div>
  );
}

/** Leaving early ends the attempt, so ask first. */
export function DailyLeaveModal({ open, ranked, onClose, onLeave }: { open: boolean; ranked: boolean; onClose: () => void; onLeave: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Challenge beenden?">
      <p className="text-sm leading-relaxed text-text/85">{ranked ? 'Dein aktueller Kontostand kommt so in die Rangliste. Heute hast du dann keinen gewerteten Versuch mehr.' : 'Dieser Versuch läuft außer Konkurrenz, du verlierst nichts.'}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>Weiterspielen</Button>
        <Button variant="danger" onClick={onLeave}>
          Beenden
        </Button>
      </div>
    </Modal>
  );
}

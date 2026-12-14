import { motion } from 'framer-motion';
import { useEffect, useState, type ReactNode } from 'react';
import { RED_PILL_TOKEN_PCT } from '../shared/quests';
import { sfx } from '../systems/SoundSystem';
import { Button } from './Button';
import { CodeRain } from './CodeRain';
import { Pill } from './PillChoice';

const LINE_MS = 2100;

/** Full-screen sequence: lines appear one after the other, then the ending content. Skippable at any time. */
function Sequence({ lines, label, children }: { lines: string[]; label: string; children: ReactNode }) {
  const [shown, setShown] = useState(1);
  const done = shown > lines.length;
  useEffect(() => {
    if (done) return;
    const t = window.setTimeout(() => setShown((n) => n + 1), LINE_MS);
    return () => window.clearTimeout(t);
  }, [shown, done]);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-[75] flex items-center justify-center overflow-y-auto bg-black px-6 py-16"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5 }}
      onClick={() => !done && setShown((n) => n + 1)}
    >
      <CodeRain opacity={0.32} className="!fixed inset-0" />
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_center,rgb(0_0_0/0.85),rgb(0_0_0/0.35))]" />
      {!done && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setShown(lines.length + 1);
          }}
          className="fixed right-4 top-[max(1rem,env(safe-area-inset-top))] z-10 h-11 rounded-xl px-4 text-sm font-semibold text-muted hover:text-text"
        >
          Überspringen
        </button>
      )}
      <div className="relative w-full max-w-xl">
        <div className="space-y-4" aria-live="polite">
          {lines.slice(0, shown).map((l, i) => (
            <motion.p
              key={l}
              initial={{ opacity: 0, filter: 'blur(6px)' }}
              animate={{ opacity: i === shown - 1 || done ? 1 : 0.55, filter: 'blur(0px)' }}
              transition={{ duration: 0.6 }}
              className="font-mono text-base leading-relaxed text-[#b8ffd2] sm:text-lg"
            >
              {l}
            </motion.p>
          ))}
        </div>
        {done && (
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="mt-8">
            {children}
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}

/** Very first start: what this place is, and the choice between the two pills. */
export function Intro({ onDone }: { onDone: (redPill: boolean) => void }) {
  const take = (red: boolean) => {
    sfx.glitch();
    onDone(red);
  };
  return (
    <Sequence
      label="Intro"
      lines={[
        'Dieses Casino hat keine Fenster, keine Uhren und keinen Ausgang.',
        'Die Karten fallen immer ein bisschen zu perfekt.',
        'Weil nichts davon echt ist.',
        'Sechs Level trennen dich vom echten Leben. Werde zur Legende, dann öffnet sich die Tür.',
      ]}
    >
      <h2 className="font-display text-2xl font-black text-gold-gradient sm:text-3xl">Welche Pille nimmst du?</h2>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {[
          { red: false, title: 'Blaue Pille', text: 'Normal: Scheiterst du, versuchst du das Level noch einmal.', color: '#4da3ff' },
          { red: true, title: 'Rote Pille', text: `Hardcore: Ein Fehler, und du bist wieder bei Level 1. Dafür +${RED_PILL_TOKEN_PCT} % Tokens.`, color: '#ff4d5e' },
        ].map((o) => (
          <button
            key={o.title}
            onClick={() => take(o.red)}
            className="flex items-center gap-4 rounded-2xl border bg-black/60 p-4 text-left transition hover:scale-[1.02] active:scale-[0.98]"
            style={{ borderColor: `${o.color}88` }}
          >
            <Pill red={o.red} size={48} />
            <span>
              <span className="block text-lg font-bold" style={{ color: o.color }}>
                {o.title}
              </span>
              <span className="mt-0.5 block text-sm text-text/75">{o.text}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">Reines Spiel mit virtuellen Coins, kein Echtgeld.</p>
    </Sequence>
  );
}

/** Level 6 cleared: the escape — and the simulation starting over. */
export function Ending({ coop, onDone }: { coop: boolean; onDone: () => void }) {
  useEffect(() => {
    sfx.bigWin();
  }, []);
  const [restart, setRestart] = useState(false);
  if (restart) {
    return (
      <Sequence key="restart" label="Neustart der Simulation" lines={['Frische Luft. Echte Sonne.', 'Dann mischt irgendwo jemand neue Karten.']}>
        <h2 className="glitch-text font-display text-3xl font-black text-[#5ee1ff] sm:text-5xl" data-text="Neustart der Simulation">
          Neustart der Simulation
        </h2>
        <p className="mt-3 text-text/80">Ab jetzt läuft der Endlos-Modus: Jede Stufe verdreifacht das Ziel. Mal sehen, wie weit {coop ? 'ihr kommt' : 'du kommst'}.</p>
        <Button variant="gold" size="lg" className="mt-6" onClick={onDone}>
          Weiter
        </Button>
      </Sequence>
    );
  }
  return (
    <Sequence
      key="escape"
      label={coop ? 'Ihr seid entkommen' : 'Du bist entkommen'}
      lines={['50.000 Coins. Der Dealer friert mitten in der Bewegung ein.', 'Die Wände flackern. Unter dem Teppich ist nur Code.', 'Hinter dem letzten Tisch steht eine Tür, die es nie gab.']}
    >
      <h2 className="font-display text-4xl font-black text-gold-gradient sm:text-6xl">{coop ? 'Ihr seid entkommen' : 'Du bist entkommen'}</h2>
      <Button variant="gold" size="lg" className="mt-6" onClick={() => setRestart(true)}>
        Durch die Tür gehen
      </Button>
    </Sequence>
  );
}

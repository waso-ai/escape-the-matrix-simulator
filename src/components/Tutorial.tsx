import { AnimatePresence, motion } from 'framer-motion';
import { Coins, Footprints, Play, ScrollText, Target, X, type LucideIcon } from 'lucide-react';
import { useEffect } from 'react';
import { useSolo } from '../hooks/useCasino';
import { useIsTouch } from '../hooks/useMedia';
import { formatCoins } from '../systems/EconomySystem';
import { Button } from './Button';
import { formatClock } from './TimerDisplay';

/** Step index → what it's about. Steps 0 and 4 are dialogs, the others let you act. */
const WALK = 1;
const BET = 2;
const PLAY = 3;
const LAST = 4;

/**
 * Short guided tour through the first level. The clock stands still while it is open;
 * walking to a table and finishing a round move it on by themselves.
 */
export function Tutorial({ place }: { place: 'floor' | 'game' | null }) {
  const solo = useSolo();
  const touch = useIsTouch();
  const step = place ? solo.tutorialStep : null;
  const run = solo.getView().run;

  // The tour follows what the player does.
  useEffect(() => {
    if (step === WALK && place === 'game') solo.setTutorialStep(BET);
    if ((step === BET || step === PLAY) && place === 'floor') solo.setTutorialStep(WALK);
  }, [step, place, solo]);
  const rounds = run.rounds;
  useEffect(() => {
    if ((step === BET || step === PLAY) && rounds > solo.tutorialRounds) solo.setTutorialStep(LAST);
  }, [rounds, step, solo]);

  // Highlight the part of the screen the step talks about (see index.css).
  useEffect(() => {
    const root = document.documentElement;
    if (step === BET) root.dataset.tour = 'bet';
    else if (step === PLAY) root.dataset.tour = 'play';
    else delete root.dataset.tour;
    return () => {
      delete root.dataset.tour;
    };
  }, [step]);

  if (step === null) return <AnimatePresence />;

  const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
    {
      icon: Target,
      title: 'Dein Ziel',
      text: `Du startest mit ${formatCoins(run.startCapital)} Coins. Mach daraus ${formatCoins(run.target)}, bevor die ${formatClock(run.timeLimitMs)} Minuten um sind. Im Tutorial steht die Uhr still.`,
    },
    {
      icon: Footprints,
      title: 'Geh zu einem Tisch',
      text: touch ? 'Tippe auf Coinflip oder Slots – deine Figur läuft von selbst hin. In der 3D-Ansicht gehst du mit den Pfeilen.' : 'Lauf mit W A S D oder den Pfeiltasten zu Coinflip oder Slots und drück E. Du kannst einen Tisch auch anklicken.',
    },
    { icon: Coins, title: 'Wähle deinen Einsatz', text: 'Tippe eine Zahl ein oder nutze ½, ×2 und Max. Kleine Einsätze halten dich länger im Spiel.' },
    { icon: Play, title: 'Spiel eine Runde', text: 'Der goldene Knopf startet die Runde. Gewinne landen sofort auf deinem Konto oben rechts.' },
    {
      icon: ScrollText,
      title: 'Quests bringen Tokens',
      text: 'Nebenbei erfüllst du Quests und bekommst dafür Tokens. Damit kaufst du zwischen den Levels Upgrades, zum Beispiel mehr Zeit. Jetzt läuft die Uhr – viel Erfolg!',
    },
  ];
  const s = STEPS[step];
  const dialog = step === 0 || step === LAST;
  const next = () => (step === LAST ? solo.endTutorial() : solo.setTutorialStep(step + 1));

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={step}
        className={
          dialog
            ? 'fixed inset-0 z-[58] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm'
            : 'pointer-events-none fixed inset-x-0 bottom-[calc(var(--dock-h,0px)+0.75rem)] z-[58] flex justify-center px-3 md:bottom-6'
        }
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
      >
        <motion.div
          role="dialog"
          aria-label={`Tutorial: ${s.title}`}
          className={`gold-border pointer-events-auto relative w-full rounded-3xl shadow-[0_24px_60px_rgb(0_0_0/0.8)] ${dialog ? 'max-w-md p-6' : 'max-w-lg p-4'}`}
          initial={{ y: 16, scale: 0.97 }}
          animate={{ y: 0, scale: 1 }}
        >
          <div className="flex items-start gap-3 pr-9">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold/15 text-gold-bright">
              <s.icon size={20} />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-gold-gradient">{s.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-text/85">{s.text}</p>
            </div>
          </div>
          <button onClick={() => solo.endTutorial()} aria-label="Tutorial überspringen" title="Überspringen" className="absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:text-text">
            <X size={18} />
          </button>
          <div className={`flex items-center justify-between gap-3 ${dialog ? 'mt-5' : 'mt-3'}`}>
            <div className="flex gap-1.5" aria-label={`Schritt ${step + 1} von ${STEPS.length}`}>
              {STEPS.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full transition-all ${i === step ? 'w-5 bg-gold' : 'w-1.5 bg-white/20'}`} />
              ))}
            </div>
            {step === WALK ? (
              <span className="text-xs text-muted">Weiter, sobald du am Tisch bist</span>
            ) : step === PLAY ? (
              <span className="text-xs text-muted">Weiter nach deiner ersten Runde</span>
            ) : (
              <Button size="sm" variant="gold" onClick={next}>
                {step === LAST ? 'Los geht’s' : 'Weiter'}
              </Button>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

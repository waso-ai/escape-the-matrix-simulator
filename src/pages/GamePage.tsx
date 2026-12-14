import { ArrowLeft } from 'lucide-react';
import { useEffect } from 'react';
import { ActivityFeed } from '../components/ActivityFeed';
import { LevelProgress } from '../components/LevelProgress';
import { TimerDisplay } from '../components/TimerDisplay';
import type { GameDefinition } from '../data/games';
import { useCasino } from '../hooks/useCasino';

export function GamePage({ game, onBack }: { game: GameDefinition; onBack: () => void }) {
  const { session, view, run, inRound } = useCasino();
  const { Component } = game;

  useEffect(() => {
    session.setCurrentGame(game.id);
    return () => session.setCurrentGame(null);
  }, [session, game.id]);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 max-md:px-3 max-md:pb-[calc(var(--dock-h,11rem)+1rem)] max-md:pt-3 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center gap-4 max-md:mb-3 max-md:flex-nowrap max-md:gap-2.5">
        <button
          onClick={onBack}
          disabled={inRound}
          title={inRound ? 'Erst die laufende Runde beenden' : 'Zurück zu den Spieltischen'}
          className="group flex items-center gap-2 rounded-xl border border-line bg-white/[0.03] py-2 pl-2.5 pr-4 text-sm font-semibold text-muted transition hover:border-gold/40 hover:text-gold-bright disabled:cursor-not-allowed disabled:opacity-40 max-md:h-11 max-md:w-11 max-md:shrink-0 max-md:justify-center max-md:p-0"
          aria-label="Zurück zu den Spieltischen"
        >
          <ArrowLeft size={18} className="transition-transform group-hover:-translate-x-0.5" /> <span className="max-md:hidden">Spieltische</span>
        </button>
        <h1 className="truncate font-display text-xl font-bold md:text-3xl tracking-wide text-gold-gradient">{game.name}</h1>
        <div className="ml-auto flex items-center gap-4">
          <TimerDisplay size="sm" />
          <div className="hidden w-64 sm:block lg:w-96">
            <LevelProgress balance={run.balance} startCapital={run.startCapital} target={run.target} />
          </div>
        </div>
      </div>
      <div className="-mt-1 mb-3 sm:hidden">
        <LevelProgress balance={run.balance} startCapital={run.startCapital} target={run.target} compact />
      </div>
      {run.status !== 'running' && (
        <div className="mb-4 rounded-2xl border border-gold/30 bg-gold/5 px-4 py-3 text-sm text-gold-bright">Das Level ist beendet – neue Einsätze sind erst im nächsten Versuch möglich.</div>
      )}
      <Component />
      {view.mode === 'multi' && !view.daily && (
        <div className="mt-6">
          <ActivityFeed items={view.feed} title="Gemeinsame Aktivität" max={6} />
        </div>
      )}
    </div>
  );
}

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
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <button
          onClick={onBack}
          disabled={inRound}
          title={inRound ? 'Erst die laufende Runde beenden' : 'Zurück zu den Spieltischen'}
          className="group flex items-center gap-2 rounded-xl border border-line bg-white/[0.03] py-2 pl-2.5 pr-4 text-sm font-semibold text-muted transition hover:border-gold/40 hover:text-gold-bright disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ArrowLeft size={18} className="transition-transform group-hover:-translate-x-0.5" /> Spieltische
        </button>
        <h1 className="font-display text-3xl font-bold tracking-wide text-gold-gradient">{game.name}</h1>
        <div className="ml-auto flex items-center gap-4">
          <TimerDisplay size="sm" />
          <div className="hidden w-64 sm:block">
            <LevelProgress balance={run.balance} startCapital={run.startCapital} target={run.target} />
          </div>
        </div>
      </div>
      {run.status !== 'running' && (
        <div className="mb-4 rounded-2xl border border-gold/30 bg-gold/5 px-4 py-3 text-sm text-gold-bright">Das Level ist beendet – neue Einsätze sind erst im nächsten Versuch möglich.</div>
      )}
      <Component />
      {view.mode === 'multi' && (
        <div className="mt-6">
          <ActivityFeed items={view.feed} title="Gemeinsame Aktivität" max={6} />
        </div>
      )}
    </div>
  );
}

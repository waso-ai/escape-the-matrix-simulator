import { AnimatePresence, motion } from 'framer-motion';
import { Hand, Layers, Plus, Square } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionDock } from '../../components/ActionDock';
import { BetSelector, defaultBet } from '../../components/BetSelector';
import { Button } from '../../components/Button';
import { ResultBanner, makeResult, type RoundResult } from '../../components/ResultBanner';
import { useCasino, useSpeed } from '../../hooks/useCasino';
import { formatCoins } from '../../systems/EconomySystem';
import { sfx } from '../../systems/SoundSystem';
import { useLostRound } from '../../hooks/useLostRound';
import { handValue, type Card, type Outcome } from '../../shared/logic/blackjack';
import type { RoundData, RoundView } from '../../shared/rounds';
import { PlayingCard } from './PlayingCard';

type Phase = 'bet' | 'dealing' | 'player' | 'dealer' | 'done';

const TITLES: Record<Outcome, string> = {
  blackjack: 'Blackjack!',
  win: 'Gewonnen',
  push: 'Push',
  lose: 'Verloren',
  bust: 'Überkauft',
  dealerBlackjack: 'Dealer hat Blackjack',
};

/** The dealer's face-down card: its value is unknown to the browser until it is turned over. */
const HOLE: Card = { id: 'hole', rank: 'A', suit: '♠' };
type BjData = Extract<RoundData, { game: 'blackjack' }>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function HandTotal({ cards, hidden }: { cards: Card[]; hidden?: boolean }) {
  if (cards.length === 0) return null;
  const visible = hidden ? cards.slice(0, 1) : cards;
  const v = handValue(visible);
  const label = hidden ? `${v.total}` : v.soft && v.total < 21 ? `${v.total - 10} / ${v.total}` : `${v.total}`;
  return (
    <motion.span
      key={label}
      initial={{ scale: 0.7, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className={`rounded-full border px-3 py-0.5 font-mono text-sm font-bold ${
        !hidden && v.total > 21 ? 'border-lose/50 bg-lose/15 text-lose' : !hidden && v.total === 21 ? 'border-gold bg-gold/15 text-gold-bright' : 'border-white/15 bg-black/40 text-text'
      }`}
    >
      {label}
    </motion.span>
  );
}

export default function BlackjackGame() {
  const { session, balance, minBet, running } = useCasino();
  const state = { balance };
  const level = { minBet };
  const speed = useSpeed();
  const [bet, setBet] = useState(() => defaultBet(minBet, balance));
  const txRef = useRef<string | null>(null);
  const [phase, setPhase] = useState<Phase>('bet');
  const [player, setPlayer] = useState<Card[]>([]);
  const [dealer, setDealer] = useState<Card[]>([]);
  const [holeHidden, setHoleHidden] = useState(true);
  const [banner, setBanner] = useState<RoundResult | null>(null);
  const [stake, setStake] = useState(0);

  const playerRef = useRef<Card[]>([]);
  const dealerRef = useRef<Card[]>([]);
  const stakeRef = useRef(0);
  const busy = useRef(false);

  const pause = (ms: number) => sleep(ms * speed);

  useLostRound(txRef, phase === 'player', () => {
    txRef.current = null;
    busy.current = false;
    setPhase('bet');
  });

  const showPlayer = (cards: Card[]) => {
    playerRef.current = cards;
    setPlayer(cards);
    sfx.card();
  };
  const showDealer = (cards: Card[]) => {
    dealerRef.current = cards;
    setDealer(cards);
    sfx.card();
  };

  /** Turn over the hole card, deal the dealer's draws one by one and credit the round. */
  const reveal = async (round: RoundView, data: BjData) => {
    setPhase('dealer');
    setHoleHidden(false);
    showDealer(data.dealer.slice(0, 2));
    await pause(650);
    for (let n = 3; n <= data.dealer.length; n++) {
      showDealer(data.dealer.slice(0, n));
      await pause(650);
    }
    const outcome = data.outcome ?? 'lose';
    txRef.current = null;
    session.finish(round.tx);
    const dTotal = handValue(data.dealer).total;
    const res = makeResult(round.wager, round.returned, {
      title: TITLES[outcome],
      detail: outcome === 'win' && dTotal > 21 ? 'Dealer überkauft' : undefined,
    });
    if (outcome === 'blackjack') res.kind = 'bigwin';
    setBanner(res);
    setPhase('done');
    busy.current = false;
    if (round.returned > round.wager) (outcome === 'blackjack' ? sfx.bigWin : sfx.win)();
    else if (round.returned === round.wager) sfx.push();
    else sfx.lose();
  };

  const deal = async () => {
    if (busy.current || (phase !== 'bet' && phase !== 'done')) return;
    busy.current = true;
    const round = await session.play({ game: 'blackjack' }, bet);
    if (round?.data.game !== 'blackjack') {
      busy.current = false;
      return;
    }
    const { data } = round;
    txRef.current = round.tx;
    stakeRef.current = round.wager;
    setStake(round.wager);
    playerRef.current = [];
    dealerRef.current = [];
    setPlayer([]);
    setDealer([]);
    setHoleHidden(true);
    setBanner(null);
    setPhase('dealing');

    await pause(200);
    showPlayer(data.player.slice(0, 1));
    await pause(380);
    showDealer(data.dealer.slice(0, 1));
    await pause(380);
    showPlayer(data.player.slice(0, 2));
    await pause(380);
    showDealer([data.dealer[0], HOLE]);
    await pause(450);

    if (round.done) return reveal(round, data);
    setPhase('player');
    busy.current = false;
  };

  const decide = async (a: 'hit' | 'stand' | 'double') => {
    if (phase !== 'player' || busy.current || !txRef.current) return;
    busy.current = true;
    const round = await session.act(txRef.current, { a });
    if (round?.data.game !== 'blackjack') {
      busy.current = false;
      return;
    }
    const { data } = round;
    if (round.wager !== stakeRef.current) {
      stakeRef.current = round.wager;
      setStake(round.wager);
      sfx.chip();
    }
    if (data.player.length > playerRef.current.length) {
      showPlayer(data.player);
      await pause(450);
    }
    if (round.done) return reveal(round, data);
    busy.current = false;
  };

  const hit = () => decide('hit');
  const stand = () => decide('stand');
  const canDouble = phase === 'player' && player.length === 2 && state.balance >= stake;
  const doubleDown = async () => {
    if (canDouble) await decide('double');
  };

  // Keyboard: H hit · S stand · D double · Enter deal
  const keyHandler = useCallback(
    (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const k = e.key.toLowerCase();
      if (k === 'h') void hit();
      else if (k === 's') void stand();
      else if (k === 'd') void doubleDown();
      else if (k === 'enter' && (phase === 'bet' || phase === 'done')) void deal();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phase, bet, player, state.balance],
  );
  useEffect(() => {
    window.addEventListener('keydown', keyHandler);
    return () => window.removeEventListener('keydown', keyHandler);
  }, [keyHandler]);

  const betting = phase === 'bet' || phase === 'done';

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div className="felt relative flex min-h-[520px] flex-col justify-between overflow-hidden rounded-[32px] p-5 max-md:min-h-[400px] max-md:rounded-3xl max-md:p-3 sm:p-8">
        <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center">
          <div className="whitespace-nowrap font-display text-sm font-bold tracking-[0.2em] text-gold/25 sm:text-2xl sm:tracking-[0.3em]">BLACKJACK ZAHLT 3 ZU 2</div>
          <div className="mt-1 text-xs uppercase tracking-[0.35em] max-sm:text-[10px] max-sm:tracking-[0.2em] text-white/20">Dealer steht auf allen 17</div>
        </div>

        {/* Dealer */}
        <div className="relative flex flex-col items-center gap-3">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-white/60">
            Dealer <HandTotal cards={dealer} hidden={holeHidden} />
          </div>
          <div className="flex min-h-[124px] items-center sm:min-h-[140px]">
            <AnimatePresence>
              {dealer.map((c, i) => (
                <PlayingCard key={i} card={c} index={i} faceDown={i === 1 && holeHidden} />
              ))}
            </AnimatePresence>
          </div>
        </div>

        <div className="relative z-10">
          <ResultBanner result={banner} />
        </div>

        {/* Player */}
        <div className="relative flex flex-col items-center gap-3">
          <div className="flex min-h-[124px] items-center sm:min-h-[140px]">
            <AnimatePresence>
              {player.map((c, i) => (
                <PlayingCard key={c.id} card={c} index={i} />
              ))}
            </AnimatePresence>
          </div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-white/60">
            Du <HandTotal cards={player} />
            {stake > 0 && !betting && (
              <span className="ml-2 rounded-full bg-black/40 px-3 py-0.5 font-mono text-sm normal-case tracking-normal text-gold-bright">
                Einsatz {formatCoins(stake)}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <ActionDock>
          {betting ? (
            <>
              <BetSelector value={bet} onChange={setBet} disabled={!betting} />
              <Button variant="gold" size="lg" onClick={() => void deal()} disabled={!running || bet > state.balance || bet < level.minBet} silent>
                <Layers size={18} /> {phase === 'done' ? 'Neue Hand' : 'Karten geben'}
              </Button>
            </>
          ) : (
            <>
              <div className="text-xs uppercase tracking-[0.18em] text-muted max-md:hidden">Deine Entscheidung</div>
              <div className="grid grid-cols-3 gap-2">
                <Button variant="success" size="lg" className="flex-col !gap-0.5 !px-2" onClick={() => void hit()} disabled={phase !== 'player'}>
                  <Plus size={18} />
                  <span className="text-xs">Hit</span>
                </Button>
                <Button variant="danger" size="lg" className="flex-col !gap-0.5 !px-2" onClick={() => void stand()} disabled={phase !== 'player'}>
                  <Hand size={18} />
                  <span className="text-xs">Stand</span>
                </Button>
                <Button variant="gold" size="lg" className="flex-col !gap-0.5 !px-2" onClick={() => void doubleDown()} disabled={!canDouble}>
                  <Square size={16} />
                  <span className="text-xs">Double</span>
                </Button>
              </div>
              <p className="text-center text-xs text-faint max-md:hidden">
                {phase === 'dealer' ? 'Dealer zieht …' : phase === 'dealing' ? 'Karten werden gegeben …' : 'Tasten: H · S · D'}
              </p>
            </>
          )}
        </ActionDock>

        <div className="panel rounded-2xl p-5 text-sm text-muted">
          <div className="mb-3 text-xs uppercase tracking-[0.18em]">Regeln</div>
          <ul className="space-y-1.5">
            <li>Komm näher an 21 als der Dealer, ohne darüber zu gehen.</li>
            <li>Blackjack (Ass + 10er) zahlt <span className="font-mono text-gold">3 : 2</span>, normaler Gewinn <span className="font-mono text-gold">1 : 1</span>.</li>
            <li>Double Down verdoppelt den Einsatz für genau eine weitere Karte.</li>
            <li>Dealer zieht bis 16 und steht ab 17. Gespielt mit 6 Decks.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

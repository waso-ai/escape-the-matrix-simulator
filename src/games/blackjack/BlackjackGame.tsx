import { AnimatePresence, motion } from 'framer-motion';
import { Hand, Layers, Plus, Square } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BetSelector, defaultBet } from '../../components/BetSelector';
import { Button } from '../../components/Button';
import { ResultBanner, makeResult, type RoundResult } from '../../components/ResultBanner';
import { useCasino, useSpeed } from '../../hooks/useCasino';
import { formatCoins } from '../../systems/EconomySystem';
import { sfx } from '../../systems/SoundSystem';
import {
  RESHUFFLE_AT,
  compareHands,
  createShoe,
  dealerShouldHit,
  handValue,
  isBlackjack,
  payoutFor,
  type Card,
  type Outcome,
} from './blackjackLogic';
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

  const shoe = useRef<Card[]>(createShoe());
  const playerRef = useRef<Card[]>([]);
  const dealerRef = useRef<Card[]>([]);
  const stakeRef = useRef(0);
  const busy = useRef(false);

  const pause = (ms: number) => sleep(ms * speed);

  const draw = () => {
    const c = shoe.current.pop();
    if (!c) {
      shoe.current = createShoe();
      return shoe.current.pop()!;
    }
    return c;
  };

  const givePlayer = () => {
    playerRef.current = [...playerRef.current, draw()];
    setPlayer(playerRef.current);
    sfx.card();
  };
  const giveDealer = () => {
    dealerRef.current = [...dealerRef.current, draw()];
    setDealer(dealerRef.current);
    sfx.card();
  };

  const finish = (outcome: Outcome) => {
    const s = stakeRef.current;
    const returned = payoutFor(outcome, s);
    if (txRef.current) session.settleRound(txRef.current, returned);
    txRef.current = null;
    const dTotal = handValue(dealerRef.current).total;
    const res = makeResult(s, returned, {
      title: TITLES[outcome],
      detail: outcome === 'win' && dTotal > 21 ? 'Dealer überkauft' : undefined,
    });
    if (outcome === 'blackjack') res.kind = 'bigwin';
    setBanner(res);
    setPhase('done');
    busy.current = false;
    if (returned > s) (outcome === 'blackjack' ? sfx.bigWin : sfx.win)();
    else if (returned === s) sfx.push();
    else sfx.lose();
  };

  const dealerPlay = async () => {
    setPhase('dealer');
    setHoleHidden(false);
    sfx.card();
    await pause(650);
    while (dealerShouldHit(dealerRef.current)) {
      giveDealer();
      await pause(650);
    }
    finish(compareHands(playerRef.current, dealerRef.current));
  };

  const deal = async () => {
    if (busy.current || (phase !== 'bet' && phase !== 'done')) return;
    busy.current = true;
    const tx = await session.beginRound('blackjack', bet);
    if (!tx) {
      busy.current = false;
      return;
    }
    txRef.current = tx;
    if (shoe.current.length < RESHUFFLE_AT) shoe.current = createShoe();
    stakeRef.current = bet;
    setStake(bet);
    playerRef.current = [];
    dealerRef.current = [];
    setPlayer([]);
    setDealer([]);
    setHoleHidden(true);
    setBanner(null);
    setPhase('dealing');

    await pause(200);
    givePlayer();
    await pause(380);
    giveDealer();
    await pause(380);
    givePlayer();
    await pause(380);
    giveDealer();
    await pause(450);

    const pBJ = isBlackjack(playerRef.current);
    const dBJ = isBlackjack(dealerRef.current);
    if (dBJ || pBJ) {
      setHoleHidden(false);
      sfx.card();
      await pause(700);
      finish(pBJ && dBJ ? 'push' : pBJ ? 'blackjack' : 'dealerBlackjack');
      return;
    }
    setPhase('player');
    busy.current = false;
  };

  const hit = async () => {
    if (phase !== 'player' || busy.current) return;
    busy.current = true;
    givePlayer();
    await pause(420);
    const total = handValue(playerRef.current).total;
    if (total > 21) {
      setHoleHidden(false);
      await pause(500);
      finish('bust');
    } else if (total === 21) {
      await dealerPlay();
    } else {
      busy.current = false;
    }
  };

  const stand = async () => {
    if (phase !== 'player' || busy.current) return;
    busy.current = true;
    await dealerPlay();
  };

  const canDouble = phase === 'player' && player.length === 2 && state.balance >= stake;

  const doubleDown = async () => {
    if (!canDouble || busy.current || !txRef.current) return;
    busy.current = true;
    if (!(await session.raiseRound(txRef.current, stakeRef.current))) {
      busy.current = false;
      return;
    }
    stakeRef.current *= 2;
    setStake(stakeRef.current);
    sfx.chip();
    givePlayer();
    await pause(500);
    if (handValue(playerRef.current).total > 21) {
      setHoleHidden(false);
      await pause(500);
      finish('bust');
    } else {
      await dealerPlay();
    }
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
      <div className="felt relative flex min-h-[520px] flex-col justify-between overflow-hidden rounded-[32px] p-5 sm:p-8">
        <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center">
          <div className="font-display text-xl font-bold tracking-[0.3em] text-gold/25 sm:text-2xl">BLACKJACK PAYS 3 TO 2</div>
          <div className="mt-1 text-xs uppercase tracking-[0.35em] text-white/20">Dealer steht auf allen 17</div>
        </div>

        {/* Dealer */}
        <div className="relative flex flex-col items-center gap-3">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-white/60">
            Dealer <HandTotal cards={dealer} hidden={holeHidden} />
          </div>
          <div className="flex min-h-[140px] items-center">
            <AnimatePresence>
              {dealer.map((c, i) => (
                <PlayingCard key={c.id} card={c} index={i} faceDown={i === 1 && holeHidden} />
              ))}
            </AnimatePresence>
          </div>
        </div>

        <div className="relative z-10">
          <ResultBanner result={banner} />
        </div>

        {/* Player */}
        <div className="relative flex flex-col items-center gap-3">
          <div className="flex min-h-[140px] items-center">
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
        <div className="panel flex flex-col gap-4 rounded-2xl p-5">
          {betting ? (
            <>
              <BetSelector value={bet} onChange={setBet} disabled={!betting} />
              <Button variant="gold" size="lg" onClick={() => void deal()} disabled={!running || bet > state.balance || bet < level.minBet} silent>
                <Layers size={18} /> {phase === 'done' ? 'Neue Hand' : 'Karten geben'}
              </Button>
            </>
          ) : (
            <>
              <div className="text-xs uppercase tracking-[0.18em] text-muted">Deine Entscheidung</div>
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
              <p className="text-center text-xs text-faint">
                {phase === 'dealer' ? 'Dealer zieht …' : phase === 'dealing' ? 'Karten werden gegeben …' : 'Tasten: H · S · D'}
              </p>
            </>
          )}
        </div>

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

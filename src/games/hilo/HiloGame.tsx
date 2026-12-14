import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUp, HandCoins } from 'lucide-react';
import { forwardRef, useRef, useState } from 'react';
import { ActionDock } from '../../components/ActionDock';
import { BetSelector, defaultBet } from '../../components/BetSelector';
import { Button } from '../../components/Button';
import { ResultBanner, makeResult, type RoundResult } from '../../components/ResultBanner';
import { useCasino } from '../../hooks/useCasino';
import { formatCoins } from '../../systems/EconomySystem';
import { sfx } from '../../systems/SoundSystem';
import { useLostRound } from '../../hooks/useLostRound';
import type { RoundData, RoundView } from '../../shared/rounds';
import {
  RANK_LABELS,
  hiloPayout,
  stepMultiplier,
  winProbability,
  type Guess,
  type HiloCard,
} from '../../shared/logic/hilo';

type HiloData = Extract<RoundData, { game: 'hilo' }>;
/** Shown until the first round brings a real card. */
const START: HiloCard = { rank: 8, suit: '♠', id: 0 };
const END_TITLES = { cashout: 'Ausgezahlt', wrong: 'Falsch geraten', tie: 'Gleich – verloren', max: 'Maximum erreicht!' };

const BigCard = forwardRef<HTMLDivElement, { card: HiloCard }>(function BigCard({ card }, ref) {
  const red = card.suit === '♥' || card.suit === '♦';
  return (
    <motion.div
      ref={ref}
      initial={{ rotateY: 90, opacity: 0, y: -20 }}
      animate={{ rotateY: 0, opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
      className={`relative flex h-52 w-36 max-md:h-44 max-md:w-[122px] flex-col justify-between rounded-2xl border border-[#d8ccb0] bg-[linear-gradient(160deg,#fffdf7,#f1eadb)] p-3 shadow-[0_20px_40px_-12px_rgb(0_0_0/0.8)] ${red ? 'text-[#c8283c]' : 'text-[#16131b]'}`}
    >
      <span className="font-display text-3xl font-black leading-none">{RANK_LABELS[card.rank - 1]}</span>
      <span className="absolute inset-0 flex items-center justify-center text-7xl">{card.suit}</span>
      <span className="self-end font-display text-3xl font-black leading-none rotate-180">{RANK_LABELS[card.rank - 1]}</span>
    </motion.div>
  );
});

export default function HiloGame() {
  const { session, balance, minBet, running } = useCasino();
  const [bet, setBet] = useState(() => defaultBet(minBet, balance));
  const [card, setCard] = useState<HiloCard>(START);
  const [trail, setTrail] = useState<HiloCard[]>([]);
  const [active, setActive] = useState(false);
  const [mult, setMult] = useState(1);
  const [steps, setSteps] = useState(0);
  const [banner, setBanner] = useState<RoundResult | null>(null);
  const tx = useRef<string | null>(null);
  const stakeRef = useRef(0);
  const busy = useRef(false);

  const finish = (round: RoundView, data: HiloData) => {
    tx.current = null;
    session.finish(round.tx);
    setActive(false);
    const res = makeResult(round.wager, round.returned, { title: data.end ? END_TITLES[data.end] : undefined });
    setBanner(res);
    round.returned > round.wager ? (res.kind === 'bigwin' ? sfx.bigWin() : sfx.win()) : sfx.lose();
  };

  useLostRound(tx, active, () => {
    tx.current = null;
    setActive(false);
  });

  const start = async () => {
    if (active || busy.current) return;
    busy.current = true;
    const round = await session.play({ game: 'hilo' }, bet);
    busy.current = false;
    if (round?.data.game !== 'hilo') return;
    tx.current = round.tx;
    stakeRef.current = round.wager;
    setCard(round.data.card);
    setActive(true);
    setMult(1);
    setSteps(0);
    setTrail([]);
    setBanner(null);
    sfx.card();
  };

  const decide = async (a: Guess | 'cashout') => {
    if (!active || busy.current || !tx.current) return;
    busy.current = true;
    const round = await session.act(tx.current, { a });
    busy.current = false;
    if (round?.data.game !== 'hilo') return;
    const { data } = round;
    if (data.card.id !== card.id) {
      setTrail((t) => [card, ...t].slice(0, 8));
      setCard(data.card);
      sfx.card();
    }
    setMult(data.mult);
    setSteps(data.steps);
    if (round.done) finish(round, data);
  };

  const guess = (g: Guess) => void decide(g);
  const cashOut = () => void (steps > 0 && decide('cashout'));

  const pHigher = winProbability(card.rank, 'higher');
  const pLower = winProbability(card.rank, 'lower');

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div className="felt flex min-h-[480px] flex-col items-center justify-center gap-6 rounded-[32px] p-6 max-md:min-h-[330px] max-md:gap-3 max-md:rounded-3xl max-md:p-3">
        <div className="flex items-center gap-8 max-md:gap-4">
          <div className="flex flex-col-reverse items-center gap-1 opacity-70">
            {trail.slice(0, 4).map((c) => (
              <span key={c.id} className="rounded-md bg-white/90 px-2 py-0.5 font-display text-sm font-black text-ink">
                {RANK_LABELS[c.rank - 1]}
                {c.suit}
              </span>
            ))}
          </div>
          <AnimatePresence mode="popLayout">
            <BigCard key={card.id} card={card} />
          </AnimatePresence>
          <div className="text-center">
            <div className="text-xs uppercase tracking-[0.2em] text-white/60">Multiplikator</div>
            <motion.div key={mult} initial={{ scale: 1.3 }} animate={{ scale: 1 }} className="font-mono text-3xl font-bold text-gold-bright sm:text-4xl">
              ×{mult.toLocaleString('de-AT', { maximumFractionDigits: 2 })}
            </motion.div>
            {active && (
              <div className="mt-1 font-mono text-sm text-white/70">= {formatCoins(hiloPayout(stakeRef.current, mult))} Coins</div>
            )}
          </div>
        </div>
        <ResultBanner result={banner} />
      </div>

      <div className="flex flex-col gap-4">
      <ActionDock>
        {!active ? (
          <>
            <BetSelector value={bet} onChange={setBet} disabled={active} />
            <Button variant="gold" size="lg" onClick={() => void start()} disabled={!running || bet > balance || bet < minBet} silent>
              Runde starten
            </Button>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="success" size="lg" className="flex-col !gap-0" onClick={() => guess('higher')} disabled={pHigher === 0}>
                <span className="flex items-center gap-1">
                  <ArrowUp size={16} /> Höher
                </span>
                <span className="font-mono text-xs opacity-80">
                  {Math.round(pHigher * 100)}% · ×{stepMultiplier(card.rank, 'higher').toLocaleString('de-AT', { maximumFractionDigits: 2 })}
                </span>
              </Button>
              <Button variant="danger" size="lg" className="flex-col !gap-0" onClick={() => guess('lower')} disabled={pLower === 0}>
                <span className="flex items-center gap-1">
                  <ArrowDown size={16} /> Tiefer
                </span>
                <span className="font-mono text-xs opacity-80">
                  {Math.round(pLower * 100)}% · ×{stepMultiplier(card.rank, 'lower').toLocaleString('de-AT', { maximumFractionDigits: 2 })}
                </span>
              </Button>
            </div>
            <Button variant="gold" size="lg" onClick={cashOut} disabled={steps === 0}>
              <HandCoins size={18} /> Auszahlen · {formatCoins(hiloPayout(stakeRef.current, mult))}
            </Button>
          </>
        )}
      </ActionDock>
      <p className="text-xs leading-relaxed text-faint md:px-2">
          Rate, ob die nächste Karte höher oder tiefer ist. Gleicher Wert verliert. Jeder Treffer multipliziert deinen Gewinn – zahl aus, bevor du falsch liegst. Hausvorteil 3 % pro Zug.
        </p>
      </div>
    </div>
  );
}

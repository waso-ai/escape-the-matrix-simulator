import { motion } from 'framer-motion';
import { useRef, useState } from 'react';
import { ActionDock } from '../../components/ActionDock';
import { BetSelector, defaultBet } from '../../components/BetSelector';
import { Button } from '../../components/Button';
import { ResultBanner, makeResult, type RoundResult } from '../../components/ResultBanner';
import { useCasino, useSpeed } from '../../hooks/useCasino';
import { formatCoins } from '../../systems/EconomySystem';
import { sfx } from '../../systems/SoundSystem';
import { COINFLIP_MULTIPLIER, type Side } from '../../shared/logic/coinflip';

const LABEL: Record<Side, string> = { heads: 'Kopf', tails: 'Zahl' };

function CoinFace({ side }: { side: Side }) {
  return (
    <div
      className="absolute inset-0 flex items-center justify-center rounded-full border-4 border-[#7a5718] bg-[radial-gradient(circle_at_35%_30%,#fff1c4,#e9c46a_45%,#9c7428)] shadow-[inset_0_0_0_6px_rgb(122_87_24/0.35),0_20px_50px_-10px_rgb(0_0_0/0.8)] [backface-visibility:hidden]"
      style={side === 'tails' ? { transform: 'rotateY(180deg)' } : undefined}
    >
      {side === 'heads' ? (
        <svg viewBox="0 0 64 64" className="h-24 w-24 text-[#6b4a14]" fill="currentColor" aria-hidden>
          <path d="M12 44l4-22 10 10 6-16 6 16 10-10 4 22z" />
          <rect x="12" y="46" width="40" height="5" rx="2" />
        </svg>
      ) : (
        <span className="font-display text-6xl font-black text-[#6b4a14]">1</span>
      )}
    </div>
  );
}

export default function CoinflipGame() {
  const { session, balance, minBet, running } = useCasino();
  const speed = useSpeed();
  const [bet, setBet] = useState(() => defaultBet(minBet, balance));
  const [pick, setPick] = useState<Side>('heads');
  const [flipping, setFlipping] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [banner, setBanner] = useState<RoundResult | null>(null);
  const [history, setHistory] = useState<Side[]>([]);
  const busy = useRef(false);

  const flip = async () => {
    if (flipping || busy.current) return;
    busy.current = true;
    const round = await session.play({ game: 'coinflip', pick }, bet);
    busy.current = false;
    if (round?.data.game !== 'coinflip') return;
    const { tx, returned, wager: stake } = round;
    const { result } = round.data;
    // Land on the correct face: heads = multiple of 360, tails = +180.
    const base = Math.ceil(rotation / 360) * 360 + 360 * 6;
    setRotation(base + (result === 'tails' ? 180 : 0));
    setFlipping(true);
    setBanner(null);
    sfx.spin();
    window.setTimeout(() => {
      session.finish(tx);
      setFlipping(false);
      setHistory((h) => [result, ...h].slice(0, 16));
      setBanner(makeResult(stake, returned, { detail: LABEL[result] }));
      returned > 0 ? sfx.win() : sfx.lose();
    }, 1600 * speed + 80);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div className="panel flex min-h-[460px] flex-col items-center justify-center gap-8 rounded-[28px] p-8 max-md:min-h-0 max-md:gap-5 max-md:p-5">
        <div className="relative h-52 w-52 max-md:h-40 max-md:w-40 [perspective:900px]">
          <motion.div
            className="relative h-full w-full [transform-style:preserve-3d]"
            animate={{ rotateY: rotation, y: flipping ? [0, -120, 0] : 0 }}
            transition={{ duration: flipping ? 1.6 * speed : 0, ease: [0.2, 0.7, 0.3, 1] }}
          >
            <CoinFace side="heads" />
            <CoinFace side="tails" />
          </motion.div>
          <div className="absolute -bottom-6 left-1/2 h-4 w-40 -translate-x-1/2 rounded-full bg-black/50 blur-md" />
        </div>
        <ResultBanner result={banner} />
        <div className="flex flex-wrap justify-center gap-1.5">
          {history.map((h, i) => (
            <span key={history.length - i} className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${h === 'heads' ? 'bg-gold/20 text-gold-bright' : 'bg-white/10 text-text'}`}>
              {LABEL[h]}
            </span>
          ))}
        </div>
      </div>

      <ActionDock>
        <BetSelector value={bet} onChange={setBet} disabled={flipping} />
        <div>
          <div className="mb-2 text-xs uppercase tracking-[0.18em] text-muted max-md:hidden">Deine Seite</div>
          <div className="grid grid-cols-2 gap-2">
            {(['heads', 'tails'] as Side[]).map((s) => (
              <Button
                key={s}
                variant={pick === s ? 'dark' : 'ghost'}
                className={pick === s ? '!border-gold/60 text-gold-bright' : ''}
                onClick={() => setPick(s)}
                disabled={flipping}
              >
                {LABEL[s]}
              </Button>
            ))}
          </div>
        </div>
        <div className="flex justify-between text-sm text-muted max-md:hidden">
          <span>Gewinn bei Treffer</span>
          <span className="font-mono text-gold-bright">{formatCoins(Math.floor(bet * COINFLIP_MULTIPLIER))}</span>
        </div>
        <Button variant="gold" size="lg" onClick={() => void flip()} disabled={!running || flipping || bet > balance || bet < minBet} silent>
          {flipping ? 'Münze fliegt …' : 'Werfen'}
        </Button>
        <p className="text-center text-xs text-faint max-md:hidden">50 : 50 · Auszahlung ×1,96 · Hausvorteil 2 %</p>
      </ActionDock>
    </div>
  );
}

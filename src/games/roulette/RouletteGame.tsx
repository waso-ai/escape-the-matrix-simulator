import { motion } from 'framer-motion';
import { Eraser, Repeat, Undo2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { ActionDock } from '../../components/ActionDock';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { ResultBanner, makeResult, type RoundResult } from '../../components/ResultBanner';
import { useCasino, useSpeed } from '../../hooks/useCasino';
import { formatCoins } from '../../systems/EconomySystem';
import { useIsPhone } from '../../hooks/useMedia';
import { sfx } from '../../systems/SoundSystem';
import { RouletteBoard } from './RouletteBoard';
import { RouletteWheel } from './RouletteWheel';
import {
  WHEEL_ORDER,
  colorOf,
  describeBet,
  settleRoulette,
  totalStake,
  type BetKey,
  type BetMap,
} from '../../shared/logic/roulette';

const SEG = 360 / WHEEL_ORDER.length;
const CHIP_FACTORS = [1, 5, 10, 25, 100, 500];

export default function RouletteGame() {
  const { session, balance, minBet, running } = useCasino();
  const state = { balance };
  const level = { minBet };
  const busy = useRef(false);
  const speed = useSpeed();
  const phone = useIsPhone();
  const chips = CHIP_FACTORS.map((f) => f * minBet);

  const [chip, setChip] = useState(chips[0]);
  const [bets, setBets] = useState<BetMap>({});
  const [placed, setPlaced] = useState<{ key: BetKey; amount: number }[]>([]);
  const [lastBets, setLastBets] = useState<BetMap>({});
  const [spinning, setSpinning] = useState(false);
  const [wheelRot, setWheelRot] = useState(0);
  const [ballRot, setBallRot] = useState(0);
  const [resultNum, setResultNum] = useState<number | null>(null);
  const [winningKeys, setWinningKeys] = useState<BetKey[]>([]);
  const [history, setHistory] = useState<number[]>([]);
  const [banner, setBanner] = useState<RoundResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const stake = totalStake(bets);
  const duration = 5.2 * speed;
  const activeChip = chips.includes(chip) ? chip : chips[0];

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((n) => (n === msg ? null : n)), 1800);
  };

  const place = (key: BetKey) => {
    if (spinning) return;
    if (stake + activeChip > state.balance) return flash('Nicht genug Coins für diesen Chip');
    sfx.chip();
    setWinningKeys([]);
    setBets((b) => ({ ...b, [key]: (b[key] ?? 0) + activeChip }));
    setPlaced((p) => [...p, { key, amount: activeChip }]);
  };

  const remove = (key: BetKey) => {
    if (spinning || !bets[key]) return;
    sfx.click();
    setBets((b) => {
      const next = { ...b };
      delete next[key];
      return next;
    });
    setPlaced((p) => p.filter((x) => x.key !== key));
  };

  const undo = () => {
    const last = placed[placed.length - 1];
    if (!last) return;
    setPlaced((p) => p.slice(0, -1));
    setBets((b) => {
      const next = { ...b, [last.key]: b[last.key] - last.amount };
      if (next[last.key] <= 0) delete next[last.key];
      return next;
    });
  };

  const clear = () => {
    setBets({});
    setPlaced([]);
  };

  const rebet = (factor = 1) => {
    const source = Object.keys(bets).length ? bets : lastBets;
    const scaled = Object.fromEntries(Object.entries(source).map(([k, v]) => [k, v * factor]));
    const total = totalStake(scaled);
    if (total === 0) return;
    if (total > state.balance) return flash('Nicht genug Coins');
    setBets(scaled);
    setPlaced(Object.entries(scaled).map(([key, amount]) => ({ key, amount })));
    setWinningKeys([]);
  };

  const spin = async () => {
    if (spinning || stake === 0 || busy.current) return;
    if (stake < level.minBet) return flash(`Mindesteinsatz: ${formatCoins(level.minBet)} Coins`);
    const tableBets = bets;
    busy.current = true;
    const round = await session.play({ game: 'roulette', bets: tableBets }, stake);
    busy.current = false;
    if (round?.data.game !== 'roulette') return flash('Einsatz nicht möglich');
    const { tx, returned } = round;
    const n = round.data.number;
    const idx = WHEEL_ORDER.indexOf(n as (typeof WHEEL_ORDER)[number]);
    const targetMod = (((-idx * SEG) % 360) + 360) % 360;
    const currentMod = ((wheelRot % 360) + 360) % 360;
    const delta = (targetMod - currentMod + 360) % 360;
    setWheelRot(wheelRot + 360 * 4 + delta);
    setBallRot(ballRot - 360 * 6);
    setSpinning(true);
    setBanner(null);
    setResultNum(null);
    setWinningKeys([]);
    if (phone) window.scrollTo({ top: 0, behavior: 'smooth' }); // the wheel is above the board
    sfx.spin();

    setTimeout(() => {
      const { winningKeys: wins } = settleRoulette(tableBets, n);
      session.finish(tx);
      setSpinning(false);
      setResultNum(n);
      setWinningKeys(wins);
      setHistory((h) => [n, ...h].slice(0, phone ? 9 : 14));
      setLastBets(tableBets);
      setBets({});
      setPlaced([]);
      const colorName = { red: 'Rot', black: 'Schwarz', green: 'Grün' }[colorOf(n)];
      const res = makeResult(stake, returned, { detail: `${n} ${colorName}` });
      setBanner(res);
      if (res.kind === 'bigwin') sfx.bigWin();
      else if (res.kind === 'win' || res.kind === 'push') sfx.win();
      else sfx.lose();
    }, duration * 1000 + 100);
  };

  return (
    <div className="grid gap-6 max-md:gap-3 lg:grid-cols-[290px_minmax(0,1fr)] lg:items-start xl:grid-cols-[400px_minmax(0,1fr)]">
      {/* Wheel column */}
      <div className="flex flex-col items-center gap-4 max-md:gap-2">
        <RouletteWheel wheelRotation={wheelRot} ballRotation={ballRot} spinning={spinning} duration={duration} result={resultNum} />
        <ResultBanner result={banner} />
        <div className="w-full">
          <div className="mb-2 text-xs uppercase tracking-[0.18em] text-muted max-md:hidden">Letzte Zahlen</div>
          <div className="flex min-h-9 max-md:min-h-0 max-md:justify-center flex-wrap gap-1.5">
            {history.length === 0 && <span className="text-sm text-faint max-md:hidden">Noch keine Drehung</span>}
            {history.map((n, i) => (
              <motion.span
                key={`${history.length - i}`}
                initial={i === 0 ? { scale: 0 } : false}
                animate={{ scale: 1 }}
                className={`flex h-8 w-8 items-center justify-center rounded-full font-mono text-xs font-bold ${
                  colorOf(n) === 'red' ? 'bg-roulette-red' : colorOf(n) === 'green' ? 'bg-[#11875a]' : 'bg-roulette-black ring-1 ring-white/15'
                } ${i === 0 ? 'ring-2 ring-gold' : 'opacity-80'}`}
              >
                {n}
              </motion.span>
            ))}
          </div>
        </div>
      </div>

      {/* Betting column */}
      <div className="flex flex-col gap-4">
        <RouletteBoard
          bets={bets}
          disabled={spinning}
          winningKeys={winningKeys}
          result={spinning ? null : resultNum}
          onPlace={place}
          onRemove={remove}
        />

        <ActionDock>
          <div className="flex items-center justify-between gap-3 md:flex-wrap">
            <div className="max-md:flex-1">
              <div className="mb-2 text-xs uppercase tracking-[0.18em] text-muted max-md:hidden">Chip wählen</div>
              <div className="flex flex-wrap gap-1.5 max-md:flex-nowrap max-md:justify-between max-md:gap-0">
                {chips.map((c, i) => (
                  <motion.button
                    key={c}
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.9 }}
                    disabled={spinning || c > state.balance}
                    onClick={() => {
                      sfx.chip();
                      setChip(c);
                    }}
                    className={`rounded-full transition disabled:opacity-30 ${activeChip === c ? 'ring-2 ring-gold-bright ring-offset-2 ring-offset-surface' : ''}`}
                    aria-label={`Chip ${c}`}
                  >
                    <Chip value={c} tier={i} size={44} />
                  </motion.button>
                ))}
              </div>
            </div>
            <div className="text-right max-md:hidden">
              <div className="text-xs uppercase tracking-[0.18em] text-muted">Einsatz gesamt</div>
              <div className="font-mono text-2xl font-bold text-gold-bright tabular">{formatCoins(stake)}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 max-md:flex-nowrap max-md:*:h-11 max-md:*:flex-1">
            <Button size="sm" onClick={undo} disabled={spinning || placed.length === 0} aria-label="Rückgängig">
              <Undo2 size={15} /> <span className="max-md:hidden">Rückgängig</span>
            </Button>
            <Button size="sm" onClick={clear} disabled={spinning || stake === 0} aria-label="Leeren">
              <Eraser size={15} /> <span className="max-md:hidden">Leeren</span>
            </Button>
            <Button size="sm" onClick={() => rebet(1)} disabled={spinning || (stake === 0 && totalStake(lastBets) === 0)} aria-label="Wiederholen">
              <Repeat size={15} /> <span className="max-md:hidden">Wiederholen</span>
            </Button>
            <Button size="sm" onClick={() => rebet(2)} disabled={spinning || (stake === 0 && totalStake(lastBets) === 0)}>
              ×2
            </Button>
          </div>

          <Button variant="gold" size="lg" onClick={() => void spin()} disabled={!running || spinning || stake === 0} silent>
            {spinning ? 'Rad dreht sich …' : phone && stake > 0 ? `Drehen · ${formatCoins(stake)}` : 'Drehen'}
          </Button>
          <div className={`min-h-5 text-center text-sm max-md:min-h-0 max-md:text-xs ${notice ? '' : 'max-md:hidden'}`}>
            {notice ? (
              <span className="text-lose">{notice}</span>
            ) : (
              <span className="text-faint">
                Klick auf ein Feld setzt einen Chip, Rechtsklick entfernt ihn.
                {Object.keys(bets).length > 0 && ` · ${Object.keys(bets).map((k) => describeBet(k).label).slice(0, 4).join(', ')}${Object.keys(bets).length > 4 ? ' …' : ''}`}
              </span>
            )}
          </div>
        </ActionDock>

        <details className="panel rounded-2xl p-4 text-sm text-muted">
          <summary className="cursor-pointer font-semibold text-text">Auszahlungen</summary>
          <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-3">
            <span>Einzelzahl</span><span className="font-mono text-gold sm:col-span-2">35 : 1</span>
            <span>Dutzend / Kolonne</span><span className="font-mono text-gold sm:col-span-2">2 : 1</span>
            <span>Rot / Schwarz</span><span className="font-mono text-gold sm:col-span-2">1 : 1</span>
            <span>Gerade / Ungerade</span><span className="font-mono text-gold sm:col-span-2">1 : 1</span>
            <span>1–18 / 19–36</span><span className="font-mono text-gold sm:col-span-2">1 : 1</span>
          </div>
          <p className="mt-3 text-faint">Europäisches Roulette mit einer Null. Bei 0 verlieren alle Außenwetten.</p>
        </details>
      </div>
    </div>
  );
}

import { animate, motion, useMotionValue } from 'framer-motion';
import { Eraser, Repeat } from 'lucide-react';
import { memo, useRef, useState } from 'react';
import { ActionDock } from '../../components/ActionDock';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { ResultBanner, makeResult, type RoundResult } from '../../components/ResultBanner';
import { useCasino, useSpeed } from '../../hooks/useCasino';
import { formatCoins } from '../../systems/EconomySystem';
import { useIsPhone } from '../../hooks/useMedia';
import { sfx } from '../../systems/SoundSystem';
import { WHEEL_COLORS, WHEEL_SEGMENTS, WHEEL_VALUES, type WheelBets, type WheelValue } from '../../shared/logic/wheel';

const N = WHEEL_SEGMENTS.length;
const SEG = 360 / N;
const CHIP_FACTORS = [1, 5, 10, 25, 100];

function polar(deg: number, r: number) {
  const a = (deg * Math.PI) / 180;
  return { x: 200 + Math.sin(a) * r, y: 200 - Math.cos(a) * r };
}

const WheelFace = memo(function WheelFace() {
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full">
      {WHEEL_SEGMENTS.map((v, i) => {
        const a0 = i * SEG - SEG / 2;
        const a1 = i * SEG + SEG / 2;
        const p0 = polar(a0, 70);
        const p1 = polar(a0, 186);
        const p2 = polar(a1, 186);
        const p3 = polar(a1, 70);
        const t = polar(i * SEG, 160);
        return (
          <g key={i}>
            <path
              d={`M${p0.x},${p0.y} L${p1.x},${p1.y} A186,186 0 0 1 ${p2.x},${p2.y} L${p3.x},${p3.y} A70,70 0 0 0 ${p0.x},${p0.y}Z`}
              fill={WHEEL_COLORS[v]}
              stroke="#0b0a0f"
              strokeWidth="1.2"
            />
            <text
              x={t.x}
              y={t.y}
              transform={`rotate(${i * SEG} ${t.x} ${t.y})`}
              textAnchor="middle"
              dominantBaseline="central"
              fontFamily="Manrope, sans-serif"
              fontWeight="800"
              fontSize="13"
              fill={v === 23 ? '#2a1a05' : '#f4eee1'}
            >
              {v}
            </text>
          </g>
        );
      })}
      <circle cx="200" cy="200" r="70" fill="#14111a" stroke="#e9c46a" strokeWidth="3" />
      <circle cx="200" cy="200" r="190" fill="none" stroke="#e9c46a" strokeWidth="6" />
      {Array.from({ length: N }).map((_, i) => {
        const p = polar(i * SEG + SEG / 2, 193);
        return <circle key={i} cx={p.x} cy={p.y} r="2.6" fill="#fff1c4" />;
      })}
    </svg>
  );
});

export default function WheelGame() {
  const { session, balance, minBet, running } = useCasino();
  const speed = useSpeed();
  const phone = useIsPhone();
  const chips = CHIP_FACTORS.map((f) => f * minBet);
  const [chip, setChip] = useState(chips[0]);
  const [bets, setBets] = useState<WheelBets>({});
  const [lastBets, setLastBets] = useState<WheelBets>({});
  const [spinning, setSpinning] = useState(false);
  const rot = useMotionValue(0);
  const wheelRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; last: number; samples: { t: number; d: number }[] } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [grabbing, setGrabbing] = useState(false);
  const [result, setResult] = useState<WheelValue | null>(null);
  const [history, setHistory] = useState<WheelValue[]>([]);
  const [banner, setBanner] = useState<RoundResult | null>(null);
  const busy = useRef(false);

  const stake = Object.values(bets).reduce((a, b) => a + (b ?? 0), 0);
  const activeChip = chips.includes(chip) ? chip : chips[0];

  const place = (v: WheelValue) => {
    if (spinning || stake + activeChip > balance) return;
    sfx.chip();
    setResult(null);
    setBets((b) => ({ ...b, [v]: (b[v] ?? 0) + activeChip }));
  };

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((n) => (n === msg ? null : n)), 2000);
  };

  /**
   * Spin the wheel. With `flick` (hand spin) direction and strength shape the animation;
   * the winning segment is always drawn by the fair RNG, so a flick can't steer the result.
   */
  const spin = async (flick?: { dir: 1 | -1; speed: number }) => {
    if (spinning || busy.current) return;
    if (stake < minBet) {
      flash(stake === 0 ? 'Setze zuerst Chips auf ein Feld' : `Mindesteinsatz: ${formatCoins(minBet)} Coins`);
      return;
    }
    const table = bets;
    busy.current = true;
    const round = await session.play({ game: 'wheel', bets: table }, stake);
    busy.current = false;
    if (round?.data.game !== 'wheel') return;
    const { tx, returned } = round;
    const seg = round.data.segment;
    const dir = flick?.dir ?? 1;
    const turns = flick ? Math.max(3, Math.min(10, Math.round(flick.speed / 220))) : 5;
    const duration = (flick ? Math.max(3, Math.min(6.5, 2.4 + flick.speed / 700)) : 4.2) * speed;
    const cur = rot.get();
    const targetMod = (((-seg * SEG) % 360) + 360) % 360;
    const curMod = ((cur % 360) + 360) % 360;
    const delta = dir > 0 ? ((targetMod - curMod + 360) % 360) + 360 * turns : -(((curMod - targetMod + 360) % 360) + 360 * turns);
    animate(rot, cur + delta, { duration, ease: [0.12, 0.6, 0.12, 1] });
    setSpinning(true);
    setBanner(null);
    setResult(null);
    sfx.spin();
    window.setTimeout(() => {
      session.finish(tx);
      const v = WHEEL_SEGMENTS[seg];
      setSpinning(false);
      setResult(v);
      setHistory((h) => [v, ...h].slice(0, 16));
      setLastBets(table);
      setBets({});
      const res = makeResult(stake, returned, { detail: `Feld ${v}` });
      setBanner(res);
      if (res.kind === 'bigwin') sfx.bigWin();
      else if (returned > 0) sfx.win();
      else sfx.lose();
    }, duration * 1000 + 100);
  };

  // ---------- hand spin: grab the wheel and flick it ----------
  const angleAt = (x: number, y: number) => {
    const r = wheelRef.current!.getBoundingClientRect();
    return (Math.atan2(y - (r.top + r.height / 2), x - (r.left + r.width / 2)) * 180) / Math.PI;
  };
  const onWheelDown = (e: React.PointerEvent) => {
    if (spinning || busy.current) return;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* capture not available — moves over the wheel still work */
    }
    drag.current = { id: e.pointerId, last: angleAt(e.clientX, e.clientY), samples: [] };
    setGrabbing(true);
  };
  const onWheelMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const a = angleAt(e.clientX, e.clientY);
    let delta = a - d.last;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    d.last = a;
    rot.set(rot.get() + delta);
    const now = performance.now();
    d.samples.push({ t: now, d: delta });
    d.samples = d.samples.filter((s) => now - s.t < 120);
  };
  const onWheelUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    setGrabbing(false);
    const now = performance.now();
    const recent = d.samples.filter((s) => now - s.t < 120);
    const span = recent.length > 1 ? (now - recent[0].t) / 1000 : 0;
    const velocity = span > 0 ? recent.reduce((a, s) => a + s.d, 0) / Math.max(span, 0.03) : 0; // deg/s
    if (Math.abs(velocity) < 250) {
      if (recent.length > 0 && Math.abs(velocity) > 20) flash('Fester anschubsen, damit sich das Rad dreht!');
      return;
    }
    void spin({ dir: velocity > 0 ? 1 : -1, speed: Math.abs(velocity) });
  };

  const rebet = () => {
    const total = Object.values(lastBets).reduce((a, b) => a + (b ?? 0), 0);
    if (total === 0 || total > balance) return;
    setBets(lastBets);
  };

  return (
    <div className="grid gap-6 max-md:gap-3 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start">
      <div className="flex flex-col items-center gap-4 max-md:gap-2">
        <div className="relative aspect-square w-full max-w-[400px] max-md:max-w-[225px] rounded-full shadow-[0_30px_80px_-20px_rgb(0_0_0/0.9),0_0_70px_-10px_rgb(233_196_106/0.25)]">
          <motion.div
            ref={wheelRef}
            className={`absolute inset-0 touch-none rounded-full ${spinning ? 'cursor-default' : grabbing ? 'cursor-grabbing' : 'cursor-grab'}`}
            style={{ rotate: rot }}
            onPointerDown={onWheelDown}
            onPointerMove={onWheelMove}
            onPointerUp={onWheelUp}
            onPointerCancel={onWheelUp}
            aria-label="Glücksrad – zum Drehen greifen und anschubsen"
          >
            <WheelFace />
          </motion.div>
          <svg viewBox="0 0 400 400" className="pointer-events-none absolute inset-0 h-full w-full">
            <path d="M186 0 L214 0 L200 26 Z" fill="#ff6b8b" stroke="#fff1c4" strokeWidth="2" />
          </svg>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <motion.div
              key={`${result}-${history.length}`}
              initial={result ? { scale: 0.4, opacity: 0 } : false}
              animate={{ scale: 1, opacity: 1 }}
              className="font-display text-4xl font-black"
              style={{ color: result ? WHEEL_COLORS[result] === '#3a3445' ? '#f4eee1' : WHEEL_COLORS[result] : '#625c6d' }}
            >
              {spinning ? '…' : result ?? '?'}
            </motion.div>
          </div>
        </div>
        <p className="text-center text-xs text-faint max-md:hidden">
          {spinning ? 'Das Rad dreht sich …' : 'Greif das Rad mit Maus oder Finger und schubs es kräftig an – oder nutze den Knopf.'}
        </p>
        {notice && <div className="rounded-xl border border-gold/40 bg-gold/10 px-3 py-1.5 text-sm text-gold-bright">{notice}</div>}
        <ResultBanner result={banner} />
        <div className="flex flex-wrap justify-center gap-1.5">
          {history.map((v, i) => (
            <span key={history.length - i} className="rounded-md px-2 py-0.5 font-mono text-xs font-bold text-white" style={{ background: WHEEL_COLORS[v] }}>
              {v}
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-5 gap-2 max-md:gap-1.5">
          {WHEEL_VALUES.map((v) => {
            const count = WHEEL_SEGMENTS.filter((s) => s === v).length;
            const amount = bets[v] ?? 0;
            return (
              <motion.button
                key={v}
                whileHover={spinning ? undefined : { y: -3 }}
                whileTap={spinning ? undefined : { scale: 0.95 }}
                onClick={() => place(v)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (!spinning) setBets((b) => ({ ...b, [v]: 0 }));
                }}
                disabled={spinning}
                className={`relative flex flex-col items-center gap-1 rounded-2xl border-2 p-3 pb-4 max-md:px-0.5 max-md:pt-2 transition ${result === v && !spinning ? 'ring-2 ring-gold-bright' : ''}`}
                style={{ borderColor: WHEEL_COLORS[v], background: `${WHEEL_COLORS[v]}22` }}
              >
                <span className="font-display text-3xl font-black">{v}</span>
                <span className="font-mono text-xs text-muted max-md:text-[11px]">{phone ? `${v}:1` : `zahlt ${v}:1`}</span>
                <span className="text-[11px] text-faint">{count}/50{phone ? '' : ' Felder'}</span>
                {amount > 0 && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="absolute -bottom-3 rounded-full border-2 border-dashed border-white/70 bg-gradient-to-b from-gold-bright to-gold-deep px-2 font-mono text-[11px] font-extrabold text-ink"
                  >
                    {formatCoins(amount)}
                  </motion.span>
                )}
              </motion.button>
            );
          })}
        </div>

        <ActionDock>
          <div className="flex items-center justify-between gap-3">
            <div className="max-md:flex-1">
              <div className="mb-2 text-xs uppercase tracking-[0.18em] text-muted max-md:hidden">Chip wählen</div>
              <div className="flex flex-wrap gap-1.5 max-md:flex-nowrap max-md:justify-between">
                {chips.map((c, i) => (
                  <motion.button
                    key={c}
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.9 }}
                    disabled={spinning || c > balance}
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
              <div className="font-mono text-2xl font-bold text-gold-bright">{formatCoins(stake)}</div>
            </div>
          </div>
          <div className="flex gap-2 max-md:*:h-11 max-md:*:flex-1">
            <Button size="sm" onClick={() => setBets({})} disabled={spinning || stake === 0}>
              <Eraser size={15} /> Leeren
            </Button>
            <Button size="sm" onClick={rebet} disabled={spinning || stake > 0 || Object.keys(lastBets).length === 0}>
              <Repeat size={15} /> Wiederholen
            </Button>
          </div>
          <Button variant="gold" size="lg" onClick={() => void spin()} disabled={!running || spinning || stake < minBet} silent>
            {spinning ? 'Rad dreht sich …' : phone && stake > 0 ? `Rad drehen · ${formatCoins(stake)}` : 'Rad drehen'}
          </Button>
          <p className="text-center text-xs text-faint max-md:hidden">Klick setzt einen Chip, Rechtsklick leert das Feld. Jedes Feld hat 96 % Auszahlungsquote.</p>
        </ActionDock>
      </div>
    </div>
  );
}

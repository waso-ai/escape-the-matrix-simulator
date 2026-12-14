import { AnimatePresence, motion } from 'framer-motion';
import { Lock } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { branchPath, crack, crackCount } from './cracks';
import { avatarStyle } from '../components/Avatar';
import { Bubble } from '../components/Emotes';
import { useSolo } from '../hooks/useCasino';
import { getTableDesign, titleText } from '../shared/cosmetics';
import { GAMES, type GameDefinition } from '../data/games';
import type { GameId } from '../shared/games';
import type { EmoteId } from '../shared/team';
import { getLevel } from '../shared/levels';
import { useIsPhone, useIsTouch } from '../hooks/useMedia';
import { sfx } from '../systems/SoundSystem';
import {
  AVATAR_R,
  PLANTS,
  PLANT_R,
  ROPES,
  SPAWN,
  TABLES,
  WORLD_H,
  WORLD_W,
  findPath,
  frontSpot,
  isFree,
  moveWithCollision,
  nearbyTable,
  type TablePlacement,
} from './layout';

const SPEED = 420; // world units per second
const POS_KEY = 'escape-matrix:floor-pos';
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

export interface OtherAvatar {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  game: GameId | null;
  skin: string;
  title: string;
  /** Quick-chat message shown right now. */
  emote?: EmoteId;
}

interface Props {
  /** Level being played: the higher, the more the simulation falls apart. */
  levelIndex: number;
  highestLevelIndex: number;
  newGames: GameId[];
  playerName: string;
  playerColor: string;
  others: OtherAvatar[];
  onEnter: (game: GameId) => void;
  /** Called (throttled) whenever the avatar moved — used for co-op sync. */
  onMove?: (x: number, y: number) => void;
}

function loadPos() {
  try {
    const p = JSON.parse(sessionStorage.getItem(POS_KEY) ?? 'null') as { x: number; y: number } | null;
    if (p && isFree(p.x, p.y)) return p;
  } catch {
    /* ignore */
  }
  return { ...SPAWN };
}

function savePos(p: { x: number; y: number }) {
  try {
    sessionStorage.setItem(POS_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

const MOVE_KEYS: Record<string, [number, number]> = {
  arrowup: [0, -1],
  w: [0, -1],
  arrowdown: [0, 1],
  s: [0, 1],
  arrowleft: [-1, 0],
  a: [-1, 0],
  arrowright: [1, 0],
  d: [1, 0],
};

/** Top-down casino floor: walk to a table and press E (or click a table) to play. */
/** Where cracks appear on the map: x %, y %, size %. Between the tables, worst ones last. */
const CRACKS_2D: [number, number, number][] = [
  [88, 88, 13], [12, 45, 14], [52, 62, 15], [6, 12, 12], [72, 47, 13], [36, 86, 14], [94, 40, 13], [30, 44, 12], [62, 90, 13], [50, 22, 14], [10, 72, 15], [80, 68, 14],
];

export function CasinoWorld({ levelIndex, highestLevelIndex, newGames, playerName, playerColor, others, onEnter, onMove }: Props) {
  const phone = useIsPhone();
  const touch = useIsTouch();
  const worldRef = useRef<HTMLDivElement>(null);
  const avatarRef = useRef<HTMLDivElement>(null);
  const pos = useRef(loadPos());
  const facing = useRef(0);
  const keys = useRef(new Set<string>());
  const target = useRef<{ path: { x: number; y: number }[]; enter?: GameId } | null>(null);
  const stuck = useRef(0);
  const lastSent = useRef(0);
  const nearRef = useRef<GameId | null>(null);
  const [near, setNear] = useState<TablePlacement | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [walking, setWalking] = useState(false);

  const games = Object.fromEntries(GAMES.map((g) => [g.id, g])) as Record<GameId, GameDefinition>;
  const look = useSolo().getProfile().look;
  const design = getTableDesign(look.table);
  const locked = (id: GameId) => games[id].unlockLevel > highestLevelIndex;

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((n) => (n === msg ? null : n)), 1800);
  }, []);

  const tryEnter = useCallback(
    (id: GameId) => {
      if (games[id].unlockLevel > highestLevelIndex) {
        sfx.lose();
        flash(`${games[id].name} ist gesperrt – ab Level ${games[id].unlockLevel + 1} (${getLevel(games[id].unlockLevel).name})`);
        return;
      }
      const t = TABLES.find((x) => x.game === id)!;
      const spot = frontSpot(t);
      if (isFree(spot.x, spot.y)) pos.current = spot;
      savePos(pos.current);
      sfx.click();
      onEnter(id);
    },
    [games, highestLevelIndex, onEnter, flash],
  );

  const enterRef = useRef(tryEnter);
  enterRef.current = tryEnter;

  // Render the avatar from refs (no React re-render per frame).
  const paint = () => {
    const el = avatarRef.current;
    if (!el) return;
    el.style.left = pct(pos.current.x, WORLD_W);
    el.style.top = pct(pos.current.y, WORLD_H);
    el.style.setProperty('--face', `${facing.current}deg`);
  };

  // Keyboard
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k in MOVE_KEYS) {
        e.preventDefault();
        keys.current.add(k);
        target.current = null;
      } else if ((k === 'e' || k === 'enter' || k === ' ') && nearRef.current) {
        e.preventDefault();
        enterRef.current(nearRef.current);
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  // Game loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let wasWalking = false;
    paint();
    // The loop must never die: any error drops the current walk order and the next frame continues.
    const step = (now: number) => {
      try {
        tick(now);
      } catch (err) {
        target.current = null;
        keys.current.clear();
        console.error('casino floor loop', err);
      }
      raf = requestAnimationFrame(step);
    };
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let dx = 0;
      let dy = 0;
      keys.current.forEach((k) => {
        const v = MOVE_KEYS[k];
        if (v) {
          dx += v[0];
          dy += v[1];
        }
      });
      const tgt = target.current;
      if (!dx && !dy && tgt) {
        if (!Array.isArray(tgt.path)) tgt.path = [];
        const wp = tgt.path[0];
        const tx = wp ? wp.x - pos.current.x : 0;
        const ty = wp ? wp.y - pos.current.y : 0;
        const dist = Math.hypot(tx, ty);
        if (!wp || dist < 6) {
          tgt.path.shift();
          if (tgt.path.length === 0) {
            target.current = null;
            if (tgt.enter && nearbyTable(pos.current.x, pos.current.y)?.game === tgt.enter) enterRef.current(tgt.enter);
          }
        } else {
          dx = tx / dist;
          dy = ty / dist;
        }
      }
      const moving = dx !== 0 || dy !== 0;
      if (moving) {
        const len = Math.hypot(dx, dy) || 1;
        const vx = (dx / len) * SPEED * dt;
        const vy = (dy / len) * SPEED * dt;
        const next = moveWithCollision(pos.current.x, pos.current.y, vx, vy);
        const progressed = Math.hypot(next.x - pos.current.x, next.y - pos.current.y);
        facing.current = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        pos.current = next;
        // Click-to-walk gave up behind an obstacle → stop (and enter if we already stand at the table).
        if (target.current && progressed < 0.2) {
          stuck.current += dt;
          if (stuck.current > 0.35) {
            const t = target.current;
            target.current = null;
            stuck.current = 0;
            if (t.enter && nearbyTable(pos.current.x, pos.current.y)?.game === t.enter) enterRef.current(t.enter);
          }
        } else stuck.current = 0;
        paint();
        if (onMove && now - lastSent.current > 110) {
          lastSent.current = now;
          onMove(Math.round(pos.current.x), Math.round(pos.current.y));
        }
      }
      if (moving !== wasWalking) {
        wasWalking = moving;
        setWalking(moving);
      }
      const n = nearbyTable(pos.current.x, pos.current.y);
      if ((n?.game ?? null) !== nearRef.current) {
        nearRef.current = n?.game ?? null;
        setNear(n);
      }
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      savePos(pos.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Announce our starting position to the partner.
  useEffect(() => {
    onMove?.(Math.round(pos.current.x), Math.round(pos.current.y));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toWorld = (clientX: number, clientY: number) => {
    const r = worldRef.current!.getBoundingClientRect();
    return { x: ((clientX - r.left) / r.width) * WORLD_W, y: ((clientY - r.top) / r.height) * WORLD_H };
  };

  const clickFloor = (e: React.PointerEvent) => {
    const p = toWorld(e.clientX, e.clientY);
    target.current = { path: findPath(pos.current, p) };
    keys.current.clear();
  };

  const clickTable = (e: React.PointerEvent, t: TablePlacement) => {
    e.stopPropagation();
    if (nearRef.current === t.game) {
      enterRef.current(t.game);
      return;
    }
    target.current = { path: findPath(pos.current, frontSpot(t)), enter: t.game };
    keys.current.clear();
  };

  const avatarWidth = phone ? 22 : pct(AVATAR_R * 2, WORLD_W);
  const nearGame = near ? games[near.game] : null;

  return (
    <div className="relative">
      <div
        ref={worldRef}
        onPointerDown={clickFloor}
        className="casino-carpet relative w-full cursor-pointer select-none overflow-hidden rounded-[28px] border border-gold/25 shadow-[inset_0_0_120px_rgb(0_0_0/0.75),0_30px_80px_-30px_rgb(0_0_0/0.9)]"
        /* Phones stretch the room in height: the rows get enough space for readable labels. */
        style={{ aspectRatio: phone ? '4 / 5' : `${WORLD_W} / ${WORLD_H}` }}
        role="application"
        aria-label="Casino-Saal. Mit WASD oder Pfeiltasten laufen, mit E einen Tisch betreten, oder auf einen Tisch klicken."
      >
        {/* VIP lounge floor */}
        <div className="absolute inset-x-0 top-0 bg-[radial-gradient(ellipse_at_50%_0%,rgb(179_140_255/0.16),transparent_70%)]" style={{ height: pct(324, WORLD_H) }} />
        <div
          className="pointer-events-none absolute z-10 whitespace-nowrap rounded-full border border-[#b38cff]/40 bg-black/70 px-[0.8em] py-[0.15em] font-display text-[clamp(7px,0.85vw,12px)] font-bold tracking-[0.3em] text-[#d9c7ff]"
          style={{ left: '50%', top: pct(phone ? 40 : 324, WORLD_H), transform: 'translate(-50%,-50%)' }}
        >
          VIP-LOUNGE
        </div>
        {/* Walls / frame */}
        <div className="pointer-events-none absolute inset-[2.2%] rounded-[22px] border border-gold/15" />
        {/* Cracks in the simulation */}
        {CRACKS_2D.slice(0, crackCount(levelIndex)).map(([x, y, size], i) => (
          <svg key={`crack${i}`} viewBox="0 0 100 100" aria-hidden className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 overflow-visible" style={{ left: `${x}%`, top: `${y}%`, width: `${size}%` }}>
            {crack(i).map((b, k) => (
              <g key={k} fill="none" strokeLinejoin="bevel">
                <path d={branchPath(b)} stroke="#3dff8b" strokeOpacity="0.35" strokeWidth={b.width * 2.6} />
                <path d={branchPath(b)} stroke="#020a05" strokeWidth={b.width * 1.2} />
              </g>
            ))}
          </svg>
        ))}
        {/* Ropes */}
        {ROPES.map((r, i) => (
          <div
            key={i}
            className="pointer-events-none absolute rounded-full bg-[linear-gradient(180deg,#b3263a,#5c0f1c)] shadow-[0_3px_6px_rgb(0_0_0/0.6)]"
            style={{ left: pct(r.x, WORLD_W), top: pct(r.y + 3, WORLD_H), width: pct(r.w, WORLD_W), height: pct(6, WORLD_H) }}
          />
        ))}
        {[34, 700, 900, WORLD_W - 34].map((x) => (
          <div
            key={x}
            className="pointer-events-none absolute h-[3.2%] w-[1.3%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#fff1c4]/50 bg-[radial-gradient(circle_at_35%_30%,#fff1c4,#9c7428)]"
            style={{ left: pct(x, WORLD_W), top: pct(324, WORLD_H) }}
          />
        ))}
        {/* Entrance */}
        <div className="pointer-events-none absolute bottom-0 flex -translate-x-1/2 items-end justify-center" style={{ left: '50%', width: pct(220, WORLD_W), height: pct(40, WORLD_H) }}>
          <div className="h-full w-full rounded-t-2xl border-x-2 border-t-2 border-gold/50 bg-gold/10" />
          <span className="absolute bottom-[18%] text-[clamp(8px,0.9vw,12px)] font-bold uppercase tracking-[0.3em] text-gold/70">Eingang</span>
        </div>
        {/* Plants */}
        {PLANTS.map((p, i) => (
          <div
            key={i}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_40%_35%,#3fd4a0,#0d5a3a_60%,#06301f)] shadow-[0_6px_14px_rgb(0_0_0/0.6)]"
            style={{ left: pct(p.x, WORLD_W), top: pct(p.y, WORLD_H), width: phone ? 14 : pct(PLANT_R * 2, WORLD_W), aspectRatio: '1' }}
          />
        ))}

        {/* Tables */}
        {TABLES.map((t) => {
          const g = games[t.game];
          const felt = design.felt ?? t.felt;
          const isLocked = locked(t.game);
          const isNear = near?.game === t.game;
          const isNew = newGames.includes(t.game);
          const radius = t.shape === 'round' || t.shape === 'oval' ? '50%' : t.shape === 'arc' ? '24px 24px 50% 50% / 24px 24px 70% 70%' : t.shape === 'machine' ? '18px 18px 8px 8px' : '18px';
          return (
            <div
              key={t.game}
              onPointerDown={(e) => clickTable(e, t)}
              className="group absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: pct(t.x, WORLD_W), top: pct(t.y, WORLD_H), width: pct(t.w, WORLD_W), height: pct(t.h, WORLD_H) }}
            >
              <motion.div
                className="relative h-full w-full"
                animate={isNear && !isLocked ? { scale: 1.04 } : { scale: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              >
                <div
                  className={`absolute inset-0 border-[3px] transition-[box-shadow,filter] duration-300 ${isLocked ? 'grayscale-[0.7] brightness-50' : ''}`}
                  style={{
                    borderRadius: radius,
                    borderColor: isNear ? '#ffe4a0' : 'rgb(233 196 106 / 0.55)',
                    background: `radial-gradient(ellipse at 50% 35%, color-mix(in oklab, ${felt} 75%, white 12%), ${felt} 60%, color-mix(in oklab, ${felt} 70%, black))`,
                    boxShadow: isNear
                      ? '0 0 0 2px rgb(255 228 160 / 0.4), 0 0 40px rgb(233 196 106 / 0.55), 0 14px 30px rgb(0 0 0 / 0.7)'
                      : isNew
                        ? '0 0 30px rgb(233 196 106 / 0.45), 0 14px 30px rgb(0 0 0 / 0.7)'
                        : '0 14px 30px rgb(0 0 0 / 0.7)',
                  }}
                />
                <div className={`absolute inset-[12%] ${isLocked ? 'opacity-25 grayscale' : ''}`}>
                  <g.Art />
                </div>
                {isLocked && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="rounded-full border border-gold/40 bg-black/70 p-[6%]">
                      <Lock className="h-[clamp(10px,1.4vw,22px)] w-[clamp(10px,1.4vw,22px)] text-gold" />
                    </div>
                  </div>
                )}
                {isNew && !isLocked && (
                  <span className="absolute -top-[14%] left-1/2 -translate-x-1/2 rounded-full bg-gold px-2 text-[clamp(7px,0.75vw,11px)] font-extrabold uppercase text-ink">Neu</span>
                )}
              </motion.div>
              {phone ? (
                <div className="pointer-events-none absolute left-1/2 top-full mt-0.5 flex w-[76px] -translate-x-1/2 flex-col items-center text-center text-[11px] leading-[1.1] [text-shadow:0_1px_3px_#000,0_0_6px_#000]">
                  <span className={`font-bold ${isLocked ? 'text-text/75' : 'text-gold-bright'}`}>{g.name}</span>
                  {isLocked && <span className="text-muted">ab Lvl {g.unlockLevel + 1}</span>}
                </div>
              ) : (
                <div className="pointer-events-none absolute left-1/2 top-full mt-[3%] -translate-x-1/2 whitespace-nowrap rounded-full border border-gold/30 bg-black/70 px-[0.7em] py-[0.15em] text-[clamp(8px,0.9vw,13px)] font-bold text-gold-bright">
                  {g.name}
                  {isLocked && <span className="ml-1 font-normal text-muted">· Lvl {g.unlockLevel + 1}</span>}
                </div>
              )}
            </div>
          );
        })}

        {/* Partner avatars */}
        {others.map((o) => {
          const at = o.game ? frontSpot(TABLES.find((t) => t.game === o.game)!) : { x: o.x, y: o.y };
          return (
            <div
              key={o.id}
              className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 transition-[left,top] duration-150 ease-linear"
              style={{ left: pct(at.x, WORLD_W), top: pct(at.y, WORLD_H), width: avatarWidth, aspectRatio: '1' }}
            >
              {o.emote && (
                <div className="absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2">
                  <Bubble key={o.emote} emote={o.emote} small />
                </div>
              )}
              <div className="flex h-full w-full items-center justify-center rounded-full border-2 border-white/80 font-display text-[clamp(9px,1.1vw,16px)] font-black text-ink shadow-[0_6px_12px_rgb(0_0_0/0.6)]" style={avatarStyle(o.skin, o.color)}>
                {o.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="absolute left-1/2 top-[112%] -translate-x-1/2 whitespace-nowrap rounded-full bg-black/75 px-1.5 text-[clamp(7px,0.8vw,11px)] font-bold" style={{ color: o.color }}>
                {o.name}
                {o.title !== 'none' && <span className="font-normal opacity-80"> · {titleText(o.title)}</span>}
                {o.game ? ` · spielt ${games[o.game].name}` : ''}
              </div>
            </div>
          );
        })}

        {/* Own avatar */}
        <div
          ref={avatarRef}
          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
          style={{ width: avatarWidth, aspectRatio: '1', left: pct(pos.current.x, WORLD_W), top: pct(pos.current.y, WORLD_H) }}
        >
          <div className="absolute inset-[-30%] rounded-full bg-[radial-gradient(circle,rgb(233_196_106/0.35),transparent_65%)]" />
          <div className={`relative h-full w-full ${walking ? 'avatar-walk' : ''}`}>
            <div className="absolute left-1/2 top-[-34%] h-0 w-0 -translate-x-1/2 border-x-[5px] border-b-[8px] border-x-transparent" style={{ borderBottomColor: playerColor, transform: 'translateX(-50%) rotate(var(--face, 0deg))', transformOrigin: '50% 260%' }} />
            <div className="flex h-full w-full items-center justify-center rounded-full border-[3px] border-[#fff1c4] font-display text-[clamp(9px,1.1vw,16px)] font-black text-ink shadow-[0_0_18px_rgb(233_196_106/0.7),0_6px_12px_rgb(0_0_0/0.6)]" style={avatarStyle(look.skin, playerColor)}>
              {playerName.slice(0, 1).toUpperCase()}
            </div>
          </div>
        </div>

        {/* Interaction prompt */}
        <AnimatePresence>
          {nearGame && (
            <motion.div
              key={nearGame.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="absolute bottom-[4%] left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-gold/50 bg-ink/90 px-4 py-2 shadow-[0_10px_30px_rgb(0_0_0/0.7)] backdrop-blur"
            >
              {locked(nearGame.id) ? (
                <span className="flex items-center gap-2 text-sm text-muted">
                  <Lock size={14} className="text-gold" /> {nearGame.name} · ab Level {nearGame.unlockLevel + 1}
                </span>
              ) : (
                <button onPointerDown={(e) => e.stopPropagation()} onClick={() => tryEnter(nearGame.id)} className="flex items-center gap-2 whitespace-nowrap text-sm font-semibold text-text max-md:min-h-9">
                  {!touch && <kbd className="rounded-md border border-gold/60 bg-gold/15 px-2 py-0.5 font-mono text-xs text-gold-bright">E</kbd>}
                  {nearGame.name} spielen
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {notice && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="absolute left-1/2 top-[4%] z-40 -translate-x-1/2 rounded-xl border border-lose/40 bg-ink/90 px-4 py-2 text-sm text-lose"
            >
              {notice}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className="mt-2 text-center text-xs text-faint">
        {touch ? (
          'Tisch antippen zum Hinlaufen'
        ) : (
          <>
            <kbd className="font-mono text-muted">WASD</kbd> / Pfeiltasten zum Laufen · <kbd className="font-mono text-muted">E</kbd> zum Spielen · oder einfach auf einen Tisch klicken
          </>
        )}
      </p>
    </div>
  );
}

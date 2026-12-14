import { AnimatePresence, motion } from 'framer-motion';
import { Lock, Maximize2, Minimize2, MousePointer2 } from 'lucide-react';
import { BalanceDisplay } from '../components/BalanceDisplay';
import { GlitchStrip } from '../components/GlitchStrip';
import { TimerDisplay } from '../components/TimerDisplay';
import { useCasino, useSolo } from '../hooks/useCasino';
import { formatCoins } from '../systems/EconomySystem';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { GAMES, type GameDefinition } from '../data/games';
import type { GameId } from '../shared/games';
import { getLevel } from '../shared/levels';
import { sfx } from '../systems/SoundSystem';
import { isTouchDevice, useIsPhone } from '../hooks/useMedia';
import { SPAWN, TABLES, WORLD_H, WORLD_W, frontSpot, isFree, moveWithCollision, nearbyTable } from '../world/layout';
import type { OtherAvatar } from '../world/CasinoWorld';
import { EMOTES, type EmoteId } from '../shared/team';
import { titleText } from '../shared/cosmetics';
import { bubbleTexture, setTableDesign } from './textures';
import { S, makeHands, makePartner, to3 } from './models';
import { buildCasinoScene } from './scene';

const EYE = 1.65; // metres
const WALK = 3.4 / S; // world units per second (3.4 m/s)
const SPRINT = 1.65;
const TURN = 2.2; // rad/s with arrow keys
const LOOK = 0.0023; // rad per mouse pixel
const POS_KEY = 'escape-matrix:floor-pos';
const YAW_KEY = 'escape-matrix:floor-yaw';

interface Props {
  levelIndex: number;
  highestLevelIndex: number;
  newGames: GameId[];
  others: OtherAvatar[];
  onEnter: (game: GameId) => void;
  onMove?: (x: number, y: number) => void;
  /** Rendered instead when WebGL is not available. */
  fallback: ReactNode;
}

function loadPose() {
  try {
    const p = JSON.parse(sessionStorage.getItem(POS_KEY) ?? 'null') as { x: number; y: number } | null;
    const yaw = Number(sessionStorage.getItem(YAW_KEY) ?? '0');
    if (p && isFree(p.x, p.y)) return { ...p, yaw: Number.isFinite(yaw) ? yaw : 0 };
  } catch {
    /* ignore */
  }
  return { ...SPAWN, yaw: 0 };
}

function savePose(x: number, y: number, yaw: number) {
  try {
    sessionStorage.setItem(POS_KEY, JSON.stringify({ x, y }));
    sessionStorage.setItem(YAW_KEY, String(yaw));
  } catch {
    /* ignore */
  }
}

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** First-person 3D casino: walk at eye height, only your hands are visible. */
export function Casino3D({ levelIndex, highestLevelIndex, newGames, others, onEnter, onMove, fallback }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const meDotRef = useRef<SVGGElement>(null);
  const [failed, setFailed] = useState(() => !webglAvailable());
  const [locked, setLocked] = useState(false);
  const [near, setNear] = useState<GameDefinition | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [touch] = useState(isTouchDevice);
  const phone = useIsPhone();
  const { view, run } = useCasino();
  const look = useSolo().getProfile().look;

  // Fullscreen applies to the whole app (not just this view), so it stays on when you sit
  // down at a table and when you come back. While it's on, the 3D view fills the screen.
  const [immersive, setImmersive] = useState(() => typeof document !== 'undefined' && !!document.fullscreenElement);
  useEffect(() => {
    const onChange = () => setImmersive(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
      return;
    }
    document.documentElement
      .requestFullscreen?.()
      ?.catch(() => setNotice('Vollbild ist in diesem Browser nicht möglich.'));
  };

  const games = Object.fromEntries(GAMES.map((g) => [g.id, g])) as Record<GameId, GameDefinition>;

  // Live data for the render loop without re-creating the scene.
  const live = useRef({ highestLevelIndex, newGames, others, onEnter, onMove });
  live.current = { highestLevelIndex, newGames, others, onEnter, onMove };
  const api = useRef<{ interact: () => void; setUnlocks: (h: number, n: GameId[]) => void; touchMove: (fx: number, turn: number) => void } | null>(null);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((n) => (n === msg ? null : n)), 2000);
  }, []);

  useEffect(() => {
    api.current?.setUnlocks(highestLevelIndex, newGames);
  }, [highestLevelIndex, newGames]);

  useEffect(() => {
    if (failed) return;
    const wrap = wrapRef.current!;
    // A fresh canvas per mount: a canvas whose context was released can't be reused.
    const canvas = document.createElement('canvas');
    canvas.className = 'absolute inset-0 h-full w-full touch-none';
    canvas.setAttribute('aria-label', '3D-Casino in Ego-Perspektive');
    wrap.prepend(canvas);
    canvasRef.current = canvas;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch {
      canvas.remove();
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    setTableDesign(look.table);
    const world = buildCasinoScene(levelIndex);
    world.setUnlocks(live.current.highestLevelIndex, live.current.newGames);
    const camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.03, 80);
    camera.rotation.order = 'YXZ';
    const hands = makeHands(look.skin);
    camera.add(hands.group);
    world.scene.add(camera);

    const pose = loadPose();
    const pos = { x: pose.x, y: pose.y };
    let yaw = pose.yaw;
    let pitch = -0.08;
    let bob = 0;
    let walkAmount = 0;
    const keys = new Set<string>();
    let touchFwd = 0;
    let touchTurn = 0;
    let entering = false;
    let nearId: GameId | null = null;
    let lastSent = 0;
    const partners = new Map<string, { group: THREE.Group; look: string; x: number; z: number; emote?: EmoteId; bubble?: THREE.Sprite }>();

    // ---------- sizing ----------
    const resize = () => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();

    // ---------- interaction ----------
    const interact = () => {
      if (entering || !nearId) return;
      const g = games[nearId];
      if (g.unlockLevel > live.current.highestLevelIndex) {
        sfx.lose();
        flash(`${g.name} ist gesperrt – ab Level ${g.unlockLevel + 1} (${getLevel(g.unlockLevel).name})`);
        return;
      }
      entering = true;
      hands.reach();
      const model = world.tables.get(g.id);
      const wait = model?.interact?.() ?? 300;
      sfx.click();
      if (g.id === 'slots') window.setTimeout(() => sfx.spin(), 200);
      const t = TABLES.find((x) => x.game === g.id)!;
      const spot = frontSpot(t);
      window.setTimeout(() => {
        // Coming back from the game you stand in front of this table, facing it.
        pos.x = spot.x;
        pos.y = spot.y;
        yaw = 0;
        savePose(spot.x, spot.y, 0);
        if (document.pointerLockElement) document.exitPointerLock();
        live.current.onEnter(g.id);
      }, wait);
    };
    api.current = {
      interact,
      setUnlocks: (h, n) => world.setUnlocks(h, n),
      touchMove: (f, t) => {
        touchFwd = f;
        touchTurn = t;
      },
    };

    // ---------- input ----------
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
        if (k.startsWith('arrow')) e.preventDefault();
        keys.add(k);
      } else if (k === 'e' || k === 'enter' || k === ' ') {
        if (nearId) {
          e.preventDefault();
          interact();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    const onBlur = () => keys.clear();
    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== canvas) return;
      yaw -= e.movementX * LOOK;
      pitch = Math.max(-1.25, Math.min(1.1, pitch - e.movementY * LOOK));
    };
    const onLockChange = () => setLocked(document.pointerLockElement === canvas);
    // Drag-to-look (mouse without pointer lock, touch)
    let drag: { id: number; x: number; y: number; moved: number } | null = null;
    const onPointerDown = (e: PointerEvent) => {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId || document.pointerLockElement === canvas) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      yaw -= dx * LOOK * 1.6;
      pitch = Math.max(-1.25, Math.min(1.1, pitch - dy * LOOK * 1.6));
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      const click = drag.moved < 6;
      drag = null;
      if (!click) return;
      if (document.pointerLockElement === canvas) interact();
      else if (e.pointerType === 'mouse') {
        // A click captures the mouse for looking around (Esc releases it).
        // Some embedded browsers forbid this — then dragging with the mouse still looks around.
        try {
          const req = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
          req?.catch?.(() => flash('Maus kann hier nicht eingefangen werden – zum Umsehen mit gedrückter Maustaste ziehen'));
        } catch {
          flash('Maus kann hier nicht eingefangen werden – zum Umsehen mit gedrückter Maustaste ziehen');
        }
      } else if (nearId) interact();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('pointerlockchange', onLockChange);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // ---------- loop ----------
    const clock = new THREE.Clock();
    const fwd = new THREE.Vector3();
    let raf = 0;
    let frame = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;
      frame++;
      try {
        // turning
        let turn = touchTurn;
        if (keys.has('arrowleft')) turn += 1;
        if (keys.has('arrowright')) turn -= 1;
        yaw += turn * TURN * dt;
        // movement in world units (x right, y = south)
        let f = touchFwd;
        let r = 0;
        if (keys.has('w') || keys.has('arrowup')) f += 1;
        if (keys.has('s') || keys.has('arrowdown')) f -= 1;
        if (keys.has('d')) r += 1;
        if (keys.has('a')) r -= 1;
        const moving = !entering && (f !== 0 || r !== 0);
        if (moving) {
          const len = Math.hypot(f, r) || 1;
          const speed = WALK * (keys.has('shift') ? SPRINT : 1) * dt;
          const fx = -Math.sin(yaw);
          const fy = -Math.cos(yaw);
          const rx = Math.cos(yaw);
          const ry = -Math.sin(yaw);
          const dx = ((fx * f + rx * r) / len) * speed;
          const dy = ((fy * f + ry * r) / len) * speed;
          const next = moveWithCollision(pos.x, pos.y, dx, dy);
          const moved = Math.hypot(next.x - pos.x, next.y - pos.y);
          pos.x = next.x;
          pos.y = next.y;
          bob += moved * S * 6.5;
          if (moved > 0.01 && performance.now() - lastSent > 110) {
            lastSent = performance.now();
            live.current.onMove?.(Math.round(pos.x), Math.round(pos.y));
          }
        }
        walkAmount += ((moving ? 1 : 0) - walkAmount) * Math.min(1, dt * 8);

        const p3 = to3(pos.x, pos.y);
        camera.position.set(p3.x, EYE + Math.sin(bob * 2) * 0.03 * walkAmount, p3.z);
        camera.rotation.set(pitch, yaw, Math.sin(bob) * 0.006 * walkAmount);
        hands.update(dt, t, walkAmount);
        world.update(dt, t);

        // what can we interact with? nearby table, or the table we look at within 4 m
        let target: GameId | null = nearbyTable(pos.x, pos.y)?.game ?? null;
        if (!target && frame % 6 === 0) {
          camera.getWorldDirection(fwd);
          let best = 4.2;
          for (const tp of TABLES) {
            const c = to3(tp.x, tp.y);
            const to = new THREE.Vector3(c.x - camera.position.x, 0, c.z - camera.position.z);
            const dist = to.length() - Math.max(tp.w, tp.h) * S * 0.5;
            if (dist > best) continue;
            to.normalize();
            const dot = to.x * fwd.x + to.z * fwd.z;
            if (dot > 0.93) {
              best = dist;
              target = tp.game;
            }
          }
        } else if (!target && frame % 6 !== 0) target = nearId;
        if (target !== nearId) {
          nearId = target;
          setNear(target ? games[target] : null);
        }

        // co-op partners
        const seen = new Set<string>();
        for (const o of live.current.others) {
          seen.add(o.id);
          let pr = partners.get(o.id);
          if (pr && pr.look !== `${o.skin}/${o.title}`) {
            world.scene.remove(pr.group); // changed clothes
            pr = undefined;
          }
          if (!pr) {
            const group = makePartner(o.name, o.color, o.skin, titleText(o.title));
            pr = { group, look: `${o.skin}/${o.title}`, x: 0, z: 0 };
            world.scene.add(group);
            const s = to3(o.x, o.y);
            pr.x = s.x;
            pr.z = s.z;
            partners.set(o.id, pr);
          }
          const at = o.game ? frontSpot(TABLES.find((x) => x.game === o.game)!) : { x: o.x, y: o.y };
          const goal = to3(at.x, at.y);
          pr.x += (goal.x - pr.x) * Math.min(1, dt * 10);
          pr.z += (goal.z - pr.z) * Math.min(1, dt * 10);
          pr.group.position.set(pr.x, Math.sin(t * 2 + pr.x) * 0.03, pr.z);
          if (pr.emote !== o.emote) {
            pr.emote = o.emote;
            if (pr.bubble) {
              pr.group.remove(pr.bubble);
              pr.bubble.material.map?.dispose();
              pr.bubble.material.dispose();
              pr.bubble = undefined;
            }
            if (o.emote) {
              pr.bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTexture(EMOTES[o.emote]), depthTest: false }));
              pr.bubble.scale.set(1.5, 0.328, 1);
              pr.bubble.position.y = 2.45;
              pr.bubble.renderOrder = 11;
              pr.group.add(pr.bubble);
            }
          }
          pr.group.rotation.y = Math.atan2(camera.position.x - pr.x, camera.position.z - pr.z);
        }
        partners.forEach((pr, id) => {
          if (!seen.has(id)) {
            world.scene.remove(pr.group);
            partners.delete(id);
          }
        });

        // minimap marker
        const dot = meDotRef.current;
        if (dot) dot.setAttribute('transform', `translate(${pos.x} ${pos.y}) rotate(${(-yaw * 180) / Math.PI})`);

        renderer.render(world.scene, camera);
      } catch (err) {
        keys.clear();
        console.error('3D casino loop', err);
      }
    };
    raf = requestAnimationFrame(loop);
    live.current.onMove?.(Math.round(pos.x), Math.round(pos.y));

    return () => {
      cancelAnimationFrame(raf);
      savePose(pos.x, pos.y, yaw);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('pointerlockchange', onLockChange);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      api.current = null;
      world.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed]);

  if (failed) return <>{fallback}</>;

  const nearLocked = near ? near.unlockLevel > highestLevelIndex : false;
  const hold = (f: number, t: number) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      api.current?.touchMove(f, t);
    },
    onPointerUp: () => api.current?.touchMove(0, 0),
    onPointerLeave: () => api.current?.touchMove(0, 0),
    onPointerCancel: () => api.current?.touchMove(0, 0),
  });

  return (
    <div>
      <div
        ref={wrapRef}
        className={
          immersive
            ? 'fixed inset-0 z-[45] select-none overflow-hidden bg-black'
            : 'relative w-full select-none overflow-hidden rounded-[28px] border border-gold/25 bg-black shadow-[0_30px_80px_-30px_rgb(0_0_0/0.9)]'
        }
        style={immersive ? undefined : { aspectRatio: phone ? '4 / 5' : '16 / 9', maxHeight: '74vh' }}
      >
        {/* In fullscreen the page HUD is hidden behind the view — show the essentials here. */}
        {immersive && (
          <div className="pointer-events-none absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-3 whitespace-nowrap rounded-2xl border border-gold/30 bg-black/65 px-3 py-1.5 backdrop-blur-sm max-md:gap-2 max-md:px-2">
            <span className="text-xs font-bold uppercase tracking-[0.18em] max-md:hidden" style={{ color: 'var(--level-accent)' }}>
              Lvl {view.level.id} · {view.level.name}
            </span>
            <TimerDisplay size="sm" />
            <BalanceDisplay balance={run.balance} />
            <span className="font-mono text-xs text-muted">Ziel {formatCoins(run.target)}</span>
          </div>
        )}

        {immersive && (
          <div className="absolute inset-x-0 top-[3.75rem] z-10 mx-auto w-fit min-w-72 max-w-[92vw] overflow-hidden rounded-xl">
            <GlitchStrip />
          </div>
        )}
        {/* crosshair */}
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 shadow-[0_0_6px_rgb(0_0_0)]" />

        {/* minimap */}
        <svg viewBox={`0 0 ${WORLD_W} ${WORLD_H}`} className={`pointer-events-none absolute right-3 top-3 w-[22%] min-w-[110px] rounded-xl border border-gold/30 bg-black/55 backdrop-blur-sm ${immersive ? 'max-md:top-28' : ''}`}>
          <rect x="34" y="34" width={WORLD_W - 68} height={WORLD_H - 68} fill="none" stroke="rgb(233 196 106 / 0.35)" strokeWidth="6" rx="20" />
          <line x1="34" x2="700" y1="324" y2="324" stroke="#8f1c2e" strokeWidth="10" />
          <line x1="900" x2={WORLD_W - 34} y1="324" y2="324" stroke="#8f1c2e" strokeWidth="10" />
          {TABLES.map((t) => {
            const lockedT = games[t.game].unlockLevel > highestLevelIndex;
            const isNear = near?.id === t.game;
            return (
              <rect
                key={t.game}
                x={t.x - t.w / 2}
                y={t.y - t.h / 2}
                width={t.w}
                height={t.h}
                rx="20"
                fill={lockedT ? 'rgb(255 255 255 / 0.12)' : isNear ? '#ffe4a0' : 'rgb(233 196 106 / 0.6)'}
              />
            );
          })}
          {others.map((o) => {
            const at = o.game ? frontSpot(TABLES.find((x) => x.game === o.game)!) : o;
            return <circle key={o.id} cx={at.x} cy={at.y} r="26" fill={o.color} stroke="#000" strokeWidth="6" />;
          })}
          <g ref={meDotRef}>
            <circle r="28" fill="#fff" stroke="#000" strokeWidth="6" />
            <path d="M0 -70 L22 -26 L-22 -26 Z" fill="#fff" />
          </g>
        </svg>

        {/* click-to-look hint */}
        <AnimatePresence>
          {!locked && !touch && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-xl border border-gold/30 bg-black/65 px-3 py-2 text-xs text-muted backdrop-blur-sm"
            >
              <MousePointer2 size={14} className="text-gold" /> Klicken oder ziehen zum Umsehen · <kbd className="text-text">Esc</kbd> gibt die Maus frei
            </motion.div>
          )}
        </AnimatePresence>

        {/* interaction prompt */}
        <AnimatePresence>
          {near && (
            <motion.div
              key={near.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="absolute bottom-[8%] left-1/2 max-md:bottom-auto max-md:top-[30%] max-md:whitespace-nowrap z-10 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-gold/50 bg-ink/85 px-4 py-2.5 shadow-[0_10px_30px_rgb(0_0_0/0.7)] backdrop-blur"
            >
              {nearLocked ? (
                <span className="flex items-center gap-2 text-sm text-muted">
                  <Lock size={14} className="text-lose" /> {near.name} · ab Level {near.unlockLevel + 1}
                </span>
              ) : (
                <button onClick={() => api.current?.interact()} className="flex items-center gap-2 text-sm font-semibold text-text">
                  <kbd className="rounded-md border border-gold/60 bg-gold/15 px-2 py-0.5 font-mono text-xs text-gold-bright">{touch ? 'Tippen' : 'E'}</kbd>
                  {near.id === 'slots' ? 'Hebel ziehen · Slots spielen' : `${near.name} spielen`}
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
              className="absolute left-1/2 top-[14%] z-10 -translate-x-1/2 rounded-xl border border-lose/40 bg-ink/90 px-4 py-2 text-sm text-lose"
            >
              {notice}
            </motion.div>
          )}
        </AnimatePresence>

        {/* touch controls */}
        {touch && (
          <div className="absolute bottom-3 left-3 z-10 grid grid-cols-3 gap-1">
            <span />
            <button className="h-11 w-11 touch-none rounded-xl border border-gold/30 bg-black/35 text-gold-bright/80 active:bg-gold/30" {...hold(1, 0)} aria-label="Vorwärts">▲</button>
            <span />
            <button className="h-11 w-11 touch-none rounded-xl border border-gold/30 bg-black/35 text-gold-bright/80 active:bg-gold/30" {...hold(0, 1)} aria-label="Links drehen">◀</button>
            <button className="h-11 w-11 touch-none rounded-xl border border-gold/30 bg-black/35 text-gold-bright/80 active:bg-gold/30" {...hold(-1, 0)} aria-label="Zurück">▼</button>
            <button className="h-11 w-11 touch-none rounded-xl border border-gold/30 bg-black/35 text-gold-bright/80 active:bg-gold/30" {...hold(0, -1)} aria-label="Rechts drehen">▶</button>
          </div>
        )}

        <button
          onClick={toggleFullscreen}
          className={`absolute ${immersive ? 'bottom-20' : 'bottom-3'} right-3 z-10 flex items-center justify-center rounded-lg border border-line bg-black/60 p-2 text-muted max-md:h-11 max-md:w-11 transition hover:text-gold-bright`}
          aria-label={immersive ? 'Vollbild beenden' : 'Vollbild'}
          title={immersive ? 'Vollbild beenden (Esc)' : 'Vollbild – bleibt auch an den Tischen aktiv'}
        >
          {immersive ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>
      <p className="mt-2 text-center text-xs text-faint">
        {touch ? (
          'Wischen zum Umsehen · Pfeile zum Laufen · Tisch antippen zum Spielen'
        ) : (
          <>
            <kbd className="font-mono text-muted">WASD</kbd> laufen · <kbd className="font-mono text-muted">Maus</kbd> umsehen · <kbd className="font-mono text-muted">Shift</kbd> rennen ·{' '}
            <kbd className="font-mono text-muted">E</kbd> spielen · <kbd className="font-mono text-muted">←→</kbd> drehen ohne Maus
          </>
        )}
      </p>
    </div>
  );
}

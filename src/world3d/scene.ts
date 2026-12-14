import * as THREE from 'three';
import { GAMES } from '../data/games';
import type { GameId } from '../shared/games';
import { PLANTS, PLANT_R, ROPES, TABLES, WALL, WORLD_H, WORLD_W } from '../world/layout';
import { GOLD_MAT, S, buildTable, disposeMaterialCache, lockRing, mat, to3, type TableModel } from './models';
import { crackCount } from '../world/cracks';
import { carpetTexture, crackTexture, signTexture, wallTexture } from './textures';

export const ROOM_W = WORLD_W * S; // 32 m
export const ROOM_D = WORLD_H * S; // 20 m
export const ROOM_H = 5.2;

export interface CasinoScene {
  scene: THREE.Scene;
  tables: Map<GameId, TableModel>;
  setUnlocks: (highestLevelIndex: number, newGames: GameId[]) => void;
  update: (dt: number, t: number) => void;
  dispose: () => void;
}

function chandelier() {
  const g = new THREE.Group();
  const crystal = mat('#fff4d6', { emissive: '#ffe0a0', emissiveIntensity: 1.4, rough: 0.1 });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6), GOLD_MAT()).translateY(0.45));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.03, 8, 40), GOLD_MAT()).rotateX(Math.PI / 2));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.025, 8, 32), GOLD_MAT()).rotateX(Math.PI / 2).translateZ(0.25));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), crystal);
    c.position.set(Math.cos(a) * 0.6, -0.12, Math.sin(a) * 0.6);
    c.scale.y = 1.8;
    g.add(c);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.05), crystal);
    c.position.set(Math.cos(a) * 0.35, -0.35, Math.sin(a) * 0.35);
    c.scale.y = 1.8;
    g.add(c);
  }
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), crystal).translateY(-0.2));
  return g;
}

function plant() {
  const g = new THREE.Group();
  const r = PLANT_R * S;
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.75, 0.6, 20), GOLD_MAT()).translateY(0.3));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.95, r * 0.95, 0.04, 20), mat('#2a170b')).translateY(0.6));
  const leaf = mat('#1f7a4f', { rough: 0.8 });
  for (let i = 0; i < 9; i++) {
    const l = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.1, 6), leaf);
    const a = (i / 9) * Math.PI * 2;
    l.position.set(Math.cos(a) * 0.12, 1.1, Math.sin(a) * 0.12);
    l.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    g.add(l);
  }
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), mat('#2a9a65', { rough: 0.8 })).translateY(1.0));
  return g;
}

/** Cracks on the walls: wall (n, w, e), position along it in m, height, size. */
const CRACKS_3D: ['n' | 'w' | 'e', number, number, number][] = [
  ['n', 5.2, 3.2, 2.6], ['w', -3, 2.8, 3], ['e', 2, 3, 3.2], ['n', -6.4, 3.4, 2.8], ['w', 5, 3.2, 2.6], ['e', -5.5, 2.6, 2.8],
  ['n', 10.5, 3, 3], ['n', -11.5, 2.8, 3.2], ['e', 7, 3.3, 2.6], ['w', 0.8, 1.8, 2.2], ['n', 2.6, 2.2, 2.2], ['e', -1.5, 1.8, 2.2],
];

/** `levelIndex`: the higher the level, the more the simulation falls apart. */
export function buildCasinoScene(levelIndex = 0): CasinoScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#07060a');
  scene.fog = new THREE.Fog('#0b0710', 14, 40);
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T) => {
    disposables.push(x);
    return x;
  };

  // ---------- lighting ----------
  scene.add(new THREE.HemisphereLight('#ffe9c4', '#2a0d16', 0.9));
  scene.add(new THREE.AmbientLight('#ffffff', 0.25));
  const lights: [number, number, string, number][] = [
    [-8, -1.5, '#ffd9a0', 22],
    [8, -1.5, '#ffd9a0', 22],
    [-8, 6, '#ffd9a0', 18],
    [8, 6, '#ffd9a0', 18],
    [0, -7, levelIndex >= 4 ? '#8dffb8' : '#c7a0ff', 20],
  ];
  lights.forEach(([x, z, c, i]) => {
    const l = new THREE.PointLight(c, i, 16, 1.6);
    l.position.set(x, ROOM_H - 1.2, z);
    scene.add(l);
  });

  // ---------- floor ----------
  const carpet = track(carpetTexture('#3a0f1c', 'rgba(233,196,106,0.18)', 'rgba(233,196,106,0.22)'));
  carpet.repeat.set(ROOM_W / 2.2, ROOM_D / 2.2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), new THREE.MeshStandardMaterial({ map: carpet, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  // VIP carpet (back area behind the rope)
  const vipDepth = (ROPES[0].y - WALL) * S + WALL * S;
  const vipTex = track(carpetTexture('#24123a', 'rgba(199,176,255,0.2)', 'rgba(199,176,255,0.25)'));
  vipTex.repeat.set(ROOM_W / 2.2, vipDepth / 2.2);
  const vip = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, vipDepth), new THREE.MeshStandardMaterial({ map: vipTex, roughness: 0.95 }));
  vip.rotation.x = -Math.PI / 2;
  vip.position.set(0, 0.005, -ROOM_D / 2 + vipDepth / 2);
  scene.add(vip);
  // central runner from the entrance
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(2.4, ROOM_D * 0.62), mat('#5c0f1c', { rough: 0.9 }));
  runner.rotation.x = -Math.PI / 2;
  runner.position.set(0, 0.006, ROOM_D * 0.19);
  scene.add(runner);
  for (const x of [-1.2, 1.2]) {
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.08, ROOM_D * 0.62), GOLD_MAT());
    edge.rotation.x = -Math.PI / 2;
    edge.position.set(x, 0.007, ROOM_D * 0.19);
    scene.add(edge);
  }

  // ---------- walls + ceiling ----------
  const wallTex = track(wallTexture());
  const inset = WALL * S * 0.5;
  const walls: [number, number, number, number][] = [
    [0, -ROOM_D / 2 + inset, ROOM_W, 0],
    [0, ROOM_D / 2 - inset, ROOM_W, Math.PI],
    [-ROOM_W / 2 + inset, 0, ROOM_D, Math.PI / 2],
    [ROOM_W / 2 - inset, 0, ROOM_D, -Math.PI / 2],
  ];
  walls.forEach(([x, z, len, rot]) => {
    const t = wallTex.clone();
    t.needsUpdate = true;
    t.repeat.set(len / 2.5, 1);
    track(t);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(len, ROOM_H), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }));
    w.position.set(x, ROOM_H / 2, z);
    w.rotation.y = rot;
    scene.add(w);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.12), GOLD_MAT());
    crown.position.set(x, ROOM_H - 0.1, z);
    crown.rotation.y = rot;
    scene.add(crown);
  });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), mat('#120a12', { rough: 0.9 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = ROOM_H;
  scene.add(ceiling);
  // coffered ceiling beams
  for (let x = -12; x <= 12; x += 6) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, ROOM_D), DARK_GOLD());
    b.position.set(x, ROOM_H - 0.12, 0);
    scene.add(b);
  }
  const chandeliers: THREE.Group[] = [];
  for (const [x, z] of [[-8, -1.5], [8, -1.5], [0, 4.5], [0, -7.2]]) {
    const c = chandelier();
    c.position.set(x, ROOM_H - 1.4, z);
    scene.add(c);
    chandeliers.push(c);
  }

  // ---------- cracks in the simulation ----------
  const cracks: THREE.MeshBasicMaterial[] = [];
  CRACKS_3D.slice(0, crackCount(levelIndex)).forEach(([wall, along, y, size], i) => {
    const m = new THREE.MeshBasicMaterial({ map: track(crackTexture(i)), transparent: true, depthWrite: false, toneMapped: false });
    const c = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m);
    const off = inset + 0.03;
    if (wall === 'n') c.position.set(along, y, -ROOM_D / 2 + off);
    else c.position.set(wall === 'w' ? -ROOM_W / 2 + off : ROOM_W / 2 - off, y, along);
    c.rotation.y = wall === 'n' ? 0 : wall === 'w' ? Math.PI / 2 : -Math.PI / 2;
    scene.add(c);
    cracks.push(m);
  });

  // ---------- entrance arch (south wall) ----------
  const arch = new THREE.Group();
  arch.position.set(0, 0, ROOM_D / 2 - inset - 0.05);
  const archMat = mat('#ffcf6b', { emissive: '#ffb84d', emissiveIntensity: 1.1 });
  arch.add(new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 0.1), archMat).translateX(-2).translateY(1.6));
  arch.add(new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 0.1), archMat).translateX(2).translateY(1.6));
  arch.add(new THREE.Mesh(new THREE.TorusGeometry(2, 0.09, 8, 40, Math.PI), archMat).translateY(3.2));
  arch.add(new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.2), mat('#050407')).translateY(1.6).translateZ(-0.02).rotateY(Math.PI));
  scene.add(arch);
  const title = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: track(signTexture('Escape the Matrix', 'Simulator · Casino', 'open')), transparent: true }),
  );
  title.scale.set(4.4, 1.5, 1);
  title.position.set(0, 4.15, -ROOM_D / 2 + inset + 0.2);
  scene.add(title);

  // ---------- VIP ropes + plants ----------
  ROPES.forEach((r) => {
    const x1 = (r.x - 800) * S;
    const x2 = (r.x + r.w - 800) * S;
    const z = (r.y + r.h / 2 - 500) * S;
    const posts = Math.max(2, Math.round((x2 - x1) / 2.2) + 1);
    for (let i = 0; i < posts; i++) {
      const x = x1 + ((x2 - x1) * i) / (posts - 1);
      scene.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.0, 10), GOLD_MAT()).translateX(x).translateY(0.5).translateZ(z));
      scene.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), GOLD_MAT()).translateX(x).translateY(1.03).translateZ(z));
      if (i < posts - 1) {
        const nx = x1 + ((x2 - x1) * (i + 1)) / (posts - 1);
        const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, 0.95, z), new THREE.Vector3((x + nx) / 2, 0.72, z), new THREE.Vector3(nx, 0.95, z));
        scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.022, 6, false), mat('#8f1c2e', { rough: 0.6 })));
      }
    }
  });
  const vipSign = new THREE.Sprite(new THREE.SpriteMaterial({ map: track(signTexture('VIP-Lounge', 'Die exklusiven Tische', 'open')), transparent: true }));
  vipSign.scale.set(2.6, 0.9, 1);
  vipSign.position.set(0, 2.6, (ROPES[0].y - 500) * S);
  scene.add(vipSign);
  PLANTS.forEach((p) => {
    const pl = plant();
    pl.position.copy(to3(p.x, p.y));
    scene.add(pl);
  });

  // ---------- tables ----------
  const tables = new Map<GameId, TableModel>();
  const signs = new Map<GameId, THREE.Sprite>();
  const rings = new Map<GameId, THREE.Group>();
  const spots = new Map<GameId, THREE.Mesh>();
  for (const p of TABLES) {
    const model = buildTable(p);
    scene.add(model.group);
    tables.set(p.game, model);
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    sign.scale.set(2.0, 0.69, 1);
    const tall = p.game === 'wheel' || p.game === 'crash' || p.game === 'plinko';
    sign.position.copy(to3(p.x, p.y)).setY(tall ? 4.25 : 2.75);
    scene.add(sign);
    signs.set(p.game, sign);
    const ring = lockRing(p);
    scene.add(ring);
    rings.set(p.game, ring);
    // soft spotlight pool on the floor
    const spot = new THREE.Mesh(
      new THREE.CircleGeometry(Math.max(p.w, p.h) * S * 0.75, 40),
      new THREE.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0.07, depthWrite: false }),
    );
    spot.rotation.x = -Math.PI / 2;
    spot.position.copy(to3(p.x, p.y)).setY(0.01);
    scene.add(spot);
    spots.set(p.game, spot);
  }

  let pulse = 0;
  const newSet = new Set<GameId>();
  const setUnlocks = (highest: number, newGames: GameId[]) => {
    newSet.clear();
    newGames.forEach((g) => newSet.add(g));
    for (const g of GAMES) {
      const locked = g.unlockLevel > highest;
      const sign = signs.get(g.id)!;
      const old = sign.material.map;
      sign.material.map = signTexture(g.name, locked ? `🔒 Ab Level ${g.unlockLevel + 1}` : newSet.has(g.id) ? '★ Neu freigeschaltet · E drücken' : g.edge, locked ? 'locked' : newSet.has(g.id) ? 'new' : 'open');
      sign.material.needsUpdate = true;
      old?.dispose();
      rings.get(g.id)!.visible = locked;
      const spot = spots.get(g.id)!;
      (spot.material as THREE.MeshBasicMaterial).color.set(locked ? '#ff6b6b' : newSet.has(g.id) ? '#ffe4a0' : '#ffd9a0');
      (spot.material as THREE.MeshBasicMaterial).opacity = locked ? 0.03 : 0.05;
    }
  };

  return {
    scene,
    tables,
    setUnlocks,
    update: (dt, t) => {
      tables.forEach((m) => m.update(dt, t));
      // the code behind the cracks flickers now and then
      cracks.forEach((m, i) => (m.opacity = Math.sin(t * 1.3 + i * 2.1) > 0.94 ? 0.45 + Math.random() * 0.5 : 0.95));
      chandeliers.forEach((c, i) => (c.rotation.y = Math.sin(t * 0.2 + i) * 0.05));
      pulse = 0.05 + Math.sin(t * 3) * 0.04;
      newSet.forEach((g) => ((spots.get(g)!.material as THREE.MeshBasicMaterial).opacity = pulse + 0.05));
    },
    dispose: () => {
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        mats.forEach((mm) => {
          (mm as THREE.MeshStandardMaterial).map?.dispose();
          mm.dispose();
        });
      });
      disposables.forEach((d) => d.dispose());
      disposeMaterialCache();
    },
  };
}

function DARK_GOLD() {
  return mat('#5a4320', { metal: 0.6, rough: 0.5 });
}

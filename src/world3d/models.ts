import * as THREE from 'three';
import { PLINKO_ROWS } from '../shared/logic/plinko';
import { getSkin, type Skin } from '../shared/cosmetics';
import type { TablePlacement } from '../world/layout';
import {
  blackjackFeltTexture,
  cardBackTexture,
  cardTexture,
  createCrashScreen,
  diceFaceTexture,
  feltTexture,
  fortuneWheelTexture,
  minesGridTexture,
  nameTagTexture,
  rouletteLayoutTexture,
  rouletteWheelTexture,
  slotStripTexture,
} from './textures';

/** World units (2D layout) → metres. 1600 × 1000 units = 32 × 20 m. */
export const S = 0.02;
export const to3 = (x: number, y: number) => new THREE.Vector3((x - 800) * S, 0, (y - 500) * S);

export const TABLE_H = 0.92;

// ---------------------------------------------------------------- materials
const matCache = new Map<string, THREE.Material>();
export function mat(color: string, opts: { metal?: number; rough?: number; emissive?: string; emissiveIntensity?: number } = {}) {
  const key = `${color}|${opts.metal ?? 0}|${opts.rough ?? 0.7}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? 0}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      metalness: opts.metal ?? 0,
      roughness: opts.rough ?? 0.7,
      ...(opts.emissive ? { emissive: new THREE.Color(opts.emissive), emissiveIntensity: opts.emissiveIntensity ?? 0 } : {}),
    });
    matCache.set(key, m);
  }
  return m;
}
export const GOLD_MAT = () => mat('#d9ad52', { metal: 0.85, rough: 0.3 });
export const WOOD_MAT = () => mat('#4a2a14', { rough: 0.55 });
export const DARK_WOOD = () => mat('#2a170b', { rough: 0.6 });
export const SKIN = () => mat('#e4b392', { rough: 0.75 });

export function disposeMaterialCache() {
  matCache.forEach((m) => m.dispose());
  matCache.clear();
}

function mesh(geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  return o;
}

function texMat(tex: THREE.Texture, opts: { rough?: number; emissive?: number } = {}) {
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: opts.rough ?? 0.9,
    ...(opts.emissive ? { emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: opts.emissive } : {}),
  });
}

// ---------------------------------------------------------------- shared props
const cardTexCache = new Map<string, THREE.Texture>();
function card(rank: string, suit: string, faceUp = true) {
  const key = faceUp ? `${rank}${suit}` : 'back';
  let tex = cardTexCache.get(key);
  if (!tex) {
    tex = faceUp ? cardTexture(rank, suit) : cardBackTexture();
    cardTexCache.set(key, tex);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.126), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

function chipStack(color: string, n: number) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const c = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.008, 20), mat(color, { rough: 0.4 }), 0, 0.004 + i * 0.0085, 0);
    c.rotation.y = i * 0.7;
    g.add(c);
  }
  return g;
}

/** Stool for the player side of a table. */
function stool() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.08, 20), mat('#5c0f1c', { rough: 0.5 }), 0, 0.72, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.68, 8), GOLD_MAT(), 0, 0.36, 0));
  g.add(mesh(new THREE.TorusGeometry(0.16, 0.012, 6, 20), GOLD_MAT(), 0, 0.3, 0).rotateX(Math.PI / 2));
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 20), GOLD_MAT(), 0, 0.015, 0));
  return g;
}

/** Rounded table top with padded rail; `shape` decides the outline. */
function tableTop(w: number, d: number, shape: 'oval' | 'rect' | 'round' | 'arc', feltMat: THREE.Material) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  if (shape === 'oval' || shape === 'round') {
    s.absellipse(0, 0, w / 2, d / 2, 0, Math.PI * 2, false, 0);
  } else if (shape === 'arc') {
    s.moveTo(-w / 2, -d / 2);
    s.lineTo(w / 2, -d / 2);
    s.absellipse(0, -d / 2, w / 2, d, 0, Math.PI, false, 0);
  } else {
    const r = Math.min(w, d) * 0.12;
    s.moveTo(-w / 2 + r, -d / 2);
    s.lineTo(w / 2 - r, -d / 2);
    s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
    s.lineTo(w / 2, d / 2 - r);
    s.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
    s.lineTo(-w / 2 + r, d / 2);
    s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
    s.lineTo(-w / 2, -d / 2 + r);
    s.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
  }
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 40 }), DARK_WOOD());
  body.rotation.x = -Math.PI / 2;
  body.position.y = TABLE_H - 0.12;
  g.add(body);
  const felt = new THREE.Mesh(new THREE.ShapeGeometry(s, 40), feltMat);
  felt.rotation.x = -Math.PI / 2;
  felt.position.y = TABLE_H + 0.056;
  felt.scale.set(0.93, 0.93, 1);
  // map UVs from shape coords to 0..1
  const uv = felt.geometry.attributes.uv as THREE.BufferAttribute;
  const pos = felt.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + d / 2) / d);
  g.add(felt);
  // gold trim line under the rail
  const trimCurve = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.015, bevelEnabled: false, curveSegments: 40 }), GOLD_MAT());
  trimCurve.rotation.x = -Math.PI / 2;
  trimCurve.position.y = TABLE_H - 0.17;
  trimCurve.scale.set(1.02, 1.02, 1);
  g.add(trimCurve);
  // pedestal
  g.add(mesh(new THREE.CylinderGeometry(Math.min(w, d) * 0.12, Math.min(w, d) * 0.2, TABLE_H - 0.15, 16), DARK_WOOD(), 0, (TABLE_H - 0.15) / 2, 0));
  g.add(mesh(new THREE.CylinderGeometry(Math.min(w, d) * 0.28, Math.min(w, d) * 0.3, 0.05, 24), GOLD_MAT(), 0, 0.025, 0));
  return g;
}

// ---------------------------------------------------------------- people
export interface Dealer {
  group: THREE.Group;
  update: (t: number) => void;
}

/** Stylised dealer: vest, white shirt, bow tie, idle head turn and dealing motion. */
export function makeDealer(vest = '#16131b', tie = '#c8283c'): Dealer {
  const g = new THREE.Group();
  const shirt = mat('#f4eee1', { rough: 0.8 });
  // legs + body
  g.add(mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.85, 12), mat('#111015'), 0, 0.43, 0));
  const torso = mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.62, 16), mat(vest, { rough: 0.6 }), 0, 1.16, 0);
  g.add(torso);
  g.add(mesh(new THREE.BoxGeometry(0.12, 0.42, 0.02), shirt, 0, 1.24, 0.17));
  g.add(mesh(new THREE.BoxGeometry(0.11, 0.05, 0.04), mat(tie, { rough: 0.4 }), 0, 1.43, 0.19));
  g.add(mesh(new THREE.SphereGeometry(0.205, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(vest), 0, 1.45, 0));
  // head
  const head = new THREE.Group();
  head.position.set(0, 1.66, 0);
  head.add(mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 10), SKIN(), 0, -0.1, 0));
  head.add(mesh(new THREE.SphereGeometry(0.12, 20, 16), SKIN()));
  const hair = mesh(new THREE.SphereGeometry(0.125, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2.1), mat('#2a1a10', { rough: 0.9 }), 0, 0.015, -0.01);
  head.add(hair);
  for (const x of [-0.042, 0.042]) head.add(mesh(new THREE.SphereGeometry(0.014, 8, 8), mat('#111'), x, 0.015, 0.11));
  head.add(mesh(new THREE.BoxGeometry(0.05, 0.008, 0.01), mat('#8a4a3a'), 0, -0.045, 0.115));
  g.add(head);
  // arms (shoulder pivots)
  const arms: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.23, 1.4, 0);
    shoulder.add(mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.36, 10), shirt, 0, -0.18, 0));
    const fore = new THREE.Group();
    fore.position.set(0, -0.36, 0);
    fore.add(mesh(new THREE.CylinderGeometry(0.048, 0.045, 0.32, 10), shirt, 0, -0.16, 0));
    fore.add(mesh(new THREE.SphereGeometry(0.05, 10, 8), SKIN(), 0, -0.35, 0));
    fore.rotation.x = -1.2;
    shoulder.add(fore);
    shoulder.rotation.x = -0.35;
    g.add(shoulder);
    arms.push(shoulder);
  }
  const phase = Math.random() * 10;
  return {
    group: g,
    update: (t) => {
      const tt = t + phase;
      head.rotation.y = Math.sin(tt * 0.5) * 0.35;
      head.rotation.x = Math.sin(tt * 0.31) * 0.05;
      // dealing motion every few seconds with the right arm
      const cycle = tt % 4;
      const deal = cycle < 0.8 ? Math.sin((cycle / 0.8) * Math.PI) : 0;
      arms[1].rotation.x = -0.35 - deal * 0.5;
      arms[1].rotation.z = -deal * 0.25;
      arms[0].rotation.x = -0.35 + Math.sin(tt * 0.7) * 0.03;
      torso.rotation.y = Math.sin(tt * 0.4) * 0.05;
    },
  };
}

/** Co-op partner: glowing figure with name tag (players have no detailed body). */
export function makePartner(name: string, color: string, skinId: string, title: string) {
  const g = new THREE.Group();
  const skin = getSkin(skinId);
  const main = skin.body ?? color;
  const body = new THREE.MeshStandardMaterial({
    color: main,
    emissive: new THREE.Color(skin.id === 'code' ? '#12994a' : main),
    emissiveIntensity: skin.glow,
    metalness: skin.metal * 0.6, // full metal looks black without an environment map
    roughness: 0.4,
    transparent: skin.opacity < 1,
    opacity: skin.opacity,
  });
  g.add(mesh(new THREE.CapsuleGeometry(0.22, 0.75, 6, 16), body, 0, 0.95, 0));
  g.add(mesh(new THREE.SphereGeometry(0.17, 20, 14), body, 0, 1.62, 0));
  g.add(mesh(new THREE.BoxGeometry(0.22, 0.06, 0.05), skin.body ? mat(skin.visor, { emissive: skin.visor, emissiveIntensity: 0.9 }) : mat(skin.visor), 0, 1.65, 0.14)); // visor
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTagTexture(name, color, title), depthTest: false }));
  tag.scale.set(0.9, title ? 0.319 : 0.225, 1);
  tag.position.y = 2.1;
  tag.renderOrder = 10;
  g.add(tag);
  return g;
}

// ---------------------------------------------------------------- first-person hands
export interface Hands {
  group: THREE.Group;
  update: (dt: number, t: number, walking: number) => void;
  reach: () => void;
}

function hand(side: 1 | -1, look: Skin) {
  const g = new THREE.Group();
  const shiny = look.metal > 0.5;
  const skin = mat(look.hand, { rough: shiny ? 0.3 : 0.75, metal: shiny ? 0.5 : 0, ...(look.glow >= 0.4 && look.body ? { emissive: look.hand, emissiveIntensity: 0.35 } : {}) });
  const sleeve = mat(look.sleeve, { rough: 0.6 });
  const cuff = mat(look.cuff, { metal: 0.6, rough: 0.3 });
  // sleeve with gold cuff (forearm going back towards the camera)
  g.add(mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.3, 14), sleeve, 0, 0, 0.17).rotateX(Math.PI / 2));
  g.add(mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.02, 14), look.id === 'classic' ? GOLD_MAT() : cuff, 0, 0, 0.025).rotateX(Math.PI / 2));
  g.add(mesh(new THREE.CylinderGeometry(0.035, 0.038, 0.05, 12), skin, 0, 0, -0.005).rotateX(Math.PI / 2)); // wrist
  // palm
  const palm = mesh(new THREE.BoxGeometry(0.075, 0.025, 0.085), skin, 0, 0, -0.07);
  g.add(palm);
  // fingers (slightly curled)
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Group();
    f.position.set(-0.028 + i * 0.019, 0, -0.112);
    f.add(mesh(new THREE.CapsuleGeometry(0.0085, 0.035, 4, 8), skin, 0, 0, -0.02).rotateX(Math.PI / 2));
    const tip = new THREE.Group();
    tip.position.z = -0.042;
    tip.add(mesh(new THREE.CapsuleGeometry(0.008, 0.022, 4, 8), skin, 0, 0, -0.014).rotateX(Math.PI / 2));
    tip.rotation.x = -0.35;
    f.add(tip);
    f.rotation.x = -0.15 - i * 0.03;
    g.add(f);
  }
  const thumb = new THREE.Group();
  thumb.position.set(-side * 0.04, 0.002, -0.06);
  thumb.add(mesh(new THREE.CapsuleGeometry(0.01, 0.04, 4, 8), skin, 0, 0, -0.025).rotateX(Math.PI / 2));
  thumb.rotation.y = side * 0.6;
  g.add(thumb);
  g.scale.x = side; // mirror left hand
  return g;
}

export function makeHands(skinId: string): Hands {
  const g = new THREE.Group();
  const left = hand(-1, getSkin(skinId));
  const right = hand(1, getSkin(skinId));
  g.add(left, right);
  let reachT = 1;
  let walkPhase = 0;
  const base = (h: THREE.Group, side: number) => {
    h.position.set(side * 0.2, -0.22, -0.38);
    h.rotation.set(0.25, side * -0.18, side * -0.25);
  };
  base(left, -1);
  base(right, 1);
  return {
    group: g,
    reach: () => {
      reachT = 0;
    },
    update: (dt, t, walking) => {
      walkPhase += dt * 9 * walking;
      const breathe = Math.sin(t * 1.6) * 0.004;
      const bobY = Math.abs(Math.sin(walkPhase)) * 0.018 * walking;
      const bobX = Math.sin(walkPhase) * 0.012 * walking;
      base(left, -1);
      base(right, 1);
      left.position.y += breathe - bobY;
      right.position.y += breathe - bobY * 0.8;
      left.position.x += bobX;
      right.position.x += bobX;
      left.position.z += Math.sin(walkPhase) * 0.02 * walking;
      right.position.z -= Math.sin(walkPhase) * 0.02 * walking;
      if (reachT < 1) {
        reachT = Math.min(1, reachT + dt * 3);
        const k = Math.sin(reachT * Math.PI);
        right.position.z -= k * 0.18;
        right.position.y += k * 0.06;
        right.rotation.x -= k * 0.5;
      }
    },
  };
}

// ---------------------------------------------------------------- tables
export interface TableModel {
  group: THREE.Group;
  update: (dt: number, t: number) => void;
  /** Interaction animation (e.g. slot lever) — returns ms to wait before entering. */
  interact?: () => number;
}

type Builder = (w: number, d: number, p: TablePlacement) => TableModel;

const rouletteTable: Builder = (w, d) => {
  const g = new THREE.Group();
  g.add(tableTop(w, d, 'oval', texMat(rouletteLayoutTexture())));
  // wheel bowl at the left end
  const bowl = new THREE.Group();
  bowl.position.set(-w * 0.32, TABLE_H + 0.06, 0);
  bowl.add(mesh(new THREE.CylinderGeometry(0.48, 0.42, 0.14, 40), WOOD_MAT(), 0, 0.05, 0));
  bowl.add(mesh(new THREE.TorusGeometry(0.46, 0.025, 8, 48), GOLD_MAT(), 0, 0.12, 0).rotateX(Math.PI / 2));
  const wheel = mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 48), [mat('#2a170b'), texMat(rouletteWheelTexture(), { rough: 0.4 }), mat('#2a170b')], 0, 0.11, 0);
  bowl.add(wheel);
  const turret = mesh(new THREE.ConeGeometry(0.06, 0.14, 16), GOLD_MAT(), 0, 0.18, 0);
  bowl.add(turret);
  const ball = mesh(new THREE.SphereGeometry(0.018, 12, 10), mat('#ffffff', { rough: 0.2 }), 0.33, 0.14, 0);
  bowl.add(ball);
  g.add(bowl);
  // chips on the layout
  [[0.2, 0.1, '#c8283c'], [0.6, -0.2, '#1f6fd1'], [-0.1, -0.3, '#e9e4d8'], [0.9, 0.25, '#138a5a']].forEach(([x, z, c]) => {
    const s = chipStack(c as string, 3 + Math.floor(Math.random() * 5));
    s.position.set(x as number, TABLE_H + 0.06, z as number);
    g.add(s);
  });
  const croupier = makeDealer('#5c0f1c', '#e9c46a');
  croupier.group.position.set(-w * 0.32, 0, -d / 2 - 0.45);
  g.add(croupier.group);
  for (const x of [-0.6, 0.4, 1.3]) {
    const s = stool();
    s.position.set(x, 0, d / 2 + 0.5);
    g.add(s);
  }
  return {
    group: g,
    update: (dt, t) => {
      wheel.rotation.y += dt * 0.9;
      const a = -t * 2.1;
      ball.position.set(Math.cos(a) * 0.33, 0.14, Math.sin(a) * 0.33);
      croupier.update(t);
    },
  };
};

const blackjackTable: Builder = (w, d) => {
  const g = new THREE.Group();
  const top = tableTop(w, d * 0.75, 'arc', texMat(blackjackFeltTexture()));
  top.rotation.y = Math.PI; // round side faces the players (+z)
  top.position.z = -d * 0.1;
  g.add(top);
  // chip tray + card shoe on the dealer side
  const tray = mesh(new THREE.BoxGeometry(0.9, 0.05, 0.22), DARK_WOOD(), 0, TABLE_H + 0.08, -d * 0.42);
  g.add(tray);
  ['#c8283c', '#1f6fd1', '#138a5a', '#e9e4d8', '#16131b', '#7c3aed'].forEach((c, i) => {
    const s = chipStack(c, 9);
    s.rotation.x = Math.PI / 2;
    s.position.set(-0.36 + i * 0.145, TABLE_H + 0.12, -d * 0.42);
    g.add(s);
  });
  const shoe = mesh(new THREE.BoxGeometry(0.16, 0.12, 0.3), mat('#2a0f3a', { rough: 0.4 }), w * 0.32, TABLE_H + 0.12, -d * 0.36);
  shoe.rotation.y = -0.4;
  g.add(shoe);
  // cards on the felt: dealer hand + player spots
  const dealerCards = [card('K', '♠'), card('', '', false)];
  dealerCards.forEach((c, i) => {
    c.position.set(-0.05 + i * 0.07, TABLE_H + 0.062 + i * 0.001, -d * 0.24);
    g.add(c);
  });
  const hands: [string, string][][] = [[['A', '♥'], ['9', '♣']], [['7', '♦'], ['10', '♠']], [['Q', '♥'], ['5', '♣']]];
  hands.forEach((h, k) => {
    const a = Math.PI * (0.3 + k * 0.2);
    h.forEach(([r, s], i) => {
      const c = card(r, s);
      c.position.set(Math.cos(a) * w * 0.32 + i * 0.03, TABLE_H + 0.062 + i * 0.001, Math.sin(a) * d * 0.25 + i * 0.02);
      c.rotation.z = -(a - Math.PI / 2) * 0.8;
      g.add(c);
    });
    const chips = chipStack(['#c8283c', '#1f6fd1', '#138a5a'][k], 4);
    chips.position.set(Math.cos(a) * w * 0.26, TABLE_H + 0.06, Math.sin(a) * d * 0.18);
    g.add(chips);
  });
  const dealer = makeDealer();
  dealer.group.position.set(0, 0, -d * 0.5 - 0.15);
  g.add(dealer.group);
  for (let k = 0; k < 3; k++) {
    const a = Math.PI * (0.3 + k * 0.2);
    const s = stool();
    s.position.set(Math.cos(a) * w * 0.5, 0, Math.sin(a) * d * 0.5 + 0.2);
    g.add(s);
  }
  return { group: g, update: (_dt, t) => dealer.update(t) };
};

const hiloTable: Builder = (w, d) => {
  const g = new THREE.Group();
  const top = tableTop(w, d * 0.75, 'arc', texMat(feltTexture('#1a3f5a')));
  top.rotation.y = Math.PI;
  top.position.z = -d * 0.1;
  g.add(top);
  const big = card('7', '♦');
  big.scale.setScalar(3);
  big.position.set(0, TABLE_H + 0.065, 0);
  g.add(big);
  const deck = new THREE.Group();
  for (let i = 0; i < 12; i++) {
    const c = card('', '', false);
    c.position.y = i * 0.002;
    deck.add(c);
  }
  deck.scale.setScalar(2);
  deck.position.set(-0.55, TABLE_H + 0.062, -0.1);
  g.add(deck);
  const up = mesh(new THREE.ConeGeometry(0.07, 0.16, 3), mat('#4fe39a', { emissive: '#4fe39a', emissiveIntensity: 0.5 }), 0.5, TABLE_H + 0.16, -0.05);
  const down = mesh(new THREE.ConeGeometry(0.07, 0.16, 3), mat('#ff6b6b', { emissive: '#ff6b6b', emissiveIntensity: 0.5 }), 0.75, TABLE_H + 0.16, -0.05);
  down.rotation.z = Math.PI;
  g.add(up, down);
  const dealer = makeDealer('#1a3f5a', '#e9c46a');
  dealer.group.position.set(0, 0, -d * 0.5 - 0.15);
  g.add(dealer.group);
  return {
    group: g,
    update: (_dt, t) => {
      dealer.update(t);
      up.position.y = TABLE_H + 0.16 + Math.sin(t * 2) * 0.03;
      down.position.y = TABLE_H + 0.16 - Math.sin(t * 2) * 0.03;
    },
  };
};

const coinflipTable: Builder = (w, d) => {
  const g = new THREE.Group();
  g.add(tableTop(w * 0.75, d * 0.95, 'round', texMat(feltTexture('#145a41'))));
  const ped = mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.3, 12), GOLD_MAT(), 0, TABLE_H + 0.2, 0);
  g.add(ped);
  const coin = new THREE.Group();
  coin.position.set(0, TABLE_H + 0.75, 0);
  const faceTex = canvasCoinTexture();
  coin.add(mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 48), [GOLD_MAT(), new THREE.MeshStandardMaterial({ map: faceTex, metalness: 0.8, roughness: 0.3 }), new THREE.MeshStandardMaterial({ map: faceTex, metalness: 0.8, roughness: 0.3 })]).rotateX(Math.PI / 2));
  g.add(coin);
  const glow = new THREE.PointLight('#ffd27a', 2, 3, 2);
  glow.position.set(0, TABLE_H + 1.2, 0.4);
  g.add(glow);
  return {
    group: g,
    update: (dt, t) => {
      coin.rotation.y += dt * 2.2;
      coin.position.y = TABLE_H + 0.75 + Math.sin(t * 1.8) * 0.05;
    },
  };
};

function canvasCoinTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const gr = ctx.createRadialGradient(100, 90, 10, 128, 128, 128);
  gr.addColorStop(0, '#fff1c4');
  gr.addColorStop(0.5, '#e9c46a');
  gr.addColorStop(1, '#8a6420');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#6b4a14';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 100, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#6b4a14';
  ctx.beginPath();
  ctx.moveTo(70, 160);
  ctx.lineTo(80, 95);
  ctx.lineTo(105, 125);
  ctx.lineTo(128, 80);
  ctx.lineTo(151, 125);
  ctx.lineTo(176, 95);
  ctx.lineTo(186, 160);
  ctx.closePath();
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let marquee: THREE.Texture | null = null;
function marqueeTexture() {
  if (marquee) return marquee;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 120;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 120);
  g.addColorStop(0, '#fff1c4');
  g.addColorStop(1, '#e9a83a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 120);
  ctx.fillStyle = '#7a1020';
  ctx.font = '900 84px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('JACKPOT', 256, 64);
  marquee = new THREE.CanvasTexture(c);
  marquee.colorSpace = THREE.SRGBColorSpace;
  return marquee;
}

/** A single slot cabinet with a pullable lever. */
function slotMachine(color: string) {
  const g = new THREE.Group();
  const body = mat(color, { rough: 0.4, metal: 0.3 });
  g.add(mesh(new THREE.BoxGeometry(0.75, 1.0, 0.6), body, 0, 0.5, 0));
  g.add(mesh(new THREE.BoxGeometry(0.75, 0.8, 0.45), body, 0, 1.4, -0.07));
  // rounded top + marquee
  const top = mesh(new THREE.CylinderGeometry(0.375, 0.375, 0.45, 24, 1, false, 0, Math.PI), body, 0, 1.8, -0.07);
  top.rotation.z = Math.PI / 2;
  top.rotation.y = Math.PI / 2;
  g.add(top);
  g.add(mesh(new THREE.BoxGeometry(0.6, 0.14, 0.02), new THREE.MeshBasicMaterial({ map: marqueeTexture(), toneMapped: false }), 0, 1.86, 0.16));
  // screen with three scrolling reels
  const frame = mesh(new THREE.BoxGeometry(0.62, 0.36, 0.05), GOLD_MAT(), 0, 1.36, 0.16);
  g.add(frame);
  const reels: THREE.Texture[] = [];
  for (let i = 0; i < 3; i++) {
    const tex = slotStripTexture();
    tex.offset.y = Math.random();
    reels.push(tex);
    g.add(mesh(new THREE.PlaneGeometry(0.17, 0.3), new THREE.MeshStandardMaterial({ map: tex, emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.55 }), -0.19 + i * 0.19, 1.36, 0.19));
  }
  g.add(mesh(new THREE.BoxGeometry(0.62, 0.012, 0.01), mat('#ff6b8b', { emissive: '#ff6b8b', emissiveIntensity: 1 }), 0, 1.36, 0.2));
  // control deck
  const deck = mesh(new THREE.BoxGeometry(0.75, 0.06, 0.25), mat('#1b1820', { rough: 0.5 }), 0, 1.02, 0.36);
  deck.rotation.x = 0.35;
  g.add(deck);
  ['#4fe39a', '#e9c46a', '#ff6b6b'].forEach((c, i) => g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 16), mat(c, { emissive: c, emissiveIntensity: 0.8 }), -0.18 + i * 0.18, 1.07, 0.38)));
  // lever on the right side
  const leverPivot = new THREE.Group();
  leverPivot.position.set(0.4, 1.15, 0.05);
  leverPivot.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 16), GOLD_MAT(), 0.02, 0, 0).rotateZ(Math.PI / 2));
  leverPivot.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 10), mat('#d9d9e0', { metal: 0.9, rough: 0.25 }), 0.05, 0.21, 0));
  leverPivot.add(mesh(new THREE.SphereGeometry(0.055, 16, 12), mat('#c8283c', { rough: 0.25 }), 0.05, 0.44, 0));
  g.add(leverPivot);
  let pullT = 1;
  let spin = 0;
  return {
    group: g,
    pull: () => {
      pullT = 0;
      spin = 1.6;
    },
    update: (dt: number) => {
      if (pullT < 1) {
        pullT = Math.min(1, pullT + dt * 2.2);
        leverPivot.rotation.x = Math.sin(pullT * Math.PI) * 1.1;
      }
      if (spin > 0) {
        spin -= dt;
        reels.forEach((r, i) => {
          if (spin > i * 0.25) r.offset.y = (r.offset.y + dt * (3 + i)) % 1;
          else r.offset.y = Math.round(r.offset.y * 8) / 8;
        });
      }
    },
  };
}

const slotsBank: Builder = (w) => {
  const g = new THREE.Group();
  const machines = [slotMachine('#3a1f5a'), slotMachine('#5c0f1c'), slotMachine('#1a3f5a')];
  machines.forEach((m, i) => {
    m.group.position.set((i - 1) * (w / 3.2), 0, 0);
    g.add(m.group);
    const s = stool();
    s.position.set((i - 1) * (w / 3.2), 0, 0.85);
    g.add(s);
  });
  let idle = 0;
  return {
    group: g,
    update: (dt) => {
      machines.forEach((m) => m.update(dt));
      idle += dt;
      if (idle > 6) {
        idle = 0;
        machines[Math.random() < 0.5 ? 0 : 2].pull(); // the neighbours play too
      }
    },
    interact: () => {
      machines[1].pull();
      return 650;
    },
  };
};

const plinkoMachine: Builder = (w) => {
  const g = new THREE.Group();
  const bw = Math.min(w * 0.7, 2.2);
  const bh = 2.4;
  const board = new THREE.Group();
  board.position.set(0, 0.35, 0);
  board.add(mesh(new THREE.BoxGeometry(bw + 0.16, bh + 0.16, 0.12), GOLD_MAT(), 0, bh / 2, -0.06));
  board.add(mesh(new THREE.BoxGeometry(bw, bh, 0.1), mat('#1b1430', { rough: 0.6 }), 0, bh / 2, 0));
  const pegGeo = new THREE.SphereGeometry(0.018, 8, 6);
  const pegMat = mat('#f4eee1', { emissive: '#f4eee1', emissiveIntensity: 0.3 });
  const spacing = bw / 15;
  const top = bh - 0.25;
  const rowH = (bh - 0.6) / PLINKO_ROWS;
  for (let r = 0; r < PLINKO_ROWS; r++)
    for (let j = 0; j < r + 3; j++) board.add(mesh(pegGeo, pegMat, (j - (r + 2) / 2) * spacing, top - r * rowH, 0.07));
  const colors = ['#ff6b8b', '#ff6b8b', '#f2b33d', '#f2b33d', '#e9c46a', '#5d6673', '#5d6673', '#5d6673', '#e9c46a', '#f2b33d', '#f2b33d', '#ff6b8b', '#ff6b8b'];
  colors.forEach((c, k) => board.add(mesh(new THREE.BoxGeometry(spacing * 0.85, 0.12, 0.06), mat(c, { emissive: c, emissiveIntensity: 0.4 }), (k - 6) * spacing, 0.18, 0.07)));
  g.add(board);
  g.add(mesh(new THREE.BoxGeometry(bw + 0.4, 0.35, 0.6), DARK_WOOD(), 0, 0.175, 0.15));
  const balls = Array.from({ length: 3 }, (_, i) => {
    const b = mesh(new THREE.SphereGeometry(0.03, 12, 10), mat('#ffe4a0', { emissive: '#e9c46a', emissiveIntensity: 0.8 }), 0, 0, 0.1);
    board.add(b);
    return { mesh: b, t: i * 1.3, path: [] as number[] };
  });
  const newPath = () => Array.from({ length: PLINKO_ROWS }, () => (Math.random() < 0.5 ? 0 : 1));
  balls.forEach((b) => (b.path = newPath()));
  return {
    group: g,
    update: (dt) => {
      balls.forEach((b) => {
        b.t += dt;
        const dur = 3.6;
        if (b.t > dur) {
          b.t = 0;
          b.path = newPath();
        }
        const f = (b.t / dur) * PLINKO_ROWS;
        const row = Math.min(PLINKO_ROWS, Math.floor(f));
        let rights = 0;
        for (let i = 0; i < row; i++) rights += b.path[i];
        const x0 = (rights - row / 2) * spacing;
        const next = row < PLINKO_ROWS ? b.path[row] : 0;
        const frac = f - row;
        const x = x0 + (row < PLINKO_ROWS ? (next - 0.5) * spacing * frac : 0);
        const y = top + 0.12 - f * rowH - Math.sin(frac * Math.PI) * -0.02;
        b.mesh.position.set(x, Math.max(0.28, y), 0.1);
      });
    },
  };
};

const wheelStand: Builder = (w) => {
  const g = new THREE.Group();
  const R = Math.min(w * 0.42, 1.25);
  g.add(mesh(new THREE.BoxGeometry(w * 0.9, 0.95, 0.7), DARK_WOOD(), 0, 0.475, 0.5));
  g.add(mesh(new THREE.BoxGeometry(w * 0.92, 0.05, 0.75), GOLD_MAT(), 0, 0.97, 0.5));
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.08, R + 1.1, 12), GOLD_MAT(), 0, (R + 1.1) / 2, -0.2));
  const wheel = new THREE.Group();
  wheel.position.set(0, R + 1.15, -0.1);
  wheel.add(mesh(new THREE.CylinderGeometry(R, R, 0.08, 64), [GOLD_MAT(), texMat(fortuneWheelTexture(), { rough: 0.5 }), DARK_WOOD()]).rotateX(Math.PI / 2));
  wheel.add(mesh(new THREE.TorusGeometry(R, 0.04, 10, 64), GOLD_MAT()));
  for (let i = 0; i < 50; i++) {
    const a = (i / 50) * Math.PI * 2;
    wheel.add(mesh(new THREE.SphereGeometry(0.022, 8, 6), mat('#fff1c4', { emissive: '#fff1c4', emissiveIntensity: 0.6 }), Math.cos(a) * (R + 0.01), Math.sin(a) * (R + 0.01), 0.05));
  }
  g.add(wheel);
  const pointer = mesh(new THREE.ConeGeometry(0.08, 0.2, 3), mat('#ff6b8b', { emissive: '#ff6b8b', emissiveIntensity: 0.6 }), 0, R * 2 + 1.25, 0);
  pointer.rotation.z = Math.PI;
  g.add(pointer);
  let speed = 0.25;
  let timer = 0;
  return {
    group: g,
    update: (dt) => {
      timer += dt;
      if (timer > 9) {
        timer = 0;
        speed = 3 + Math.random() * 2;
      }
      speed = Math.max(0.12, speed * Math.pow(0.55, dt));
      wheel.rotation.z -= speed * dt;
    },
  };
};

const crashStation: Builder = (w) => {
  const g = new THREE.Group();
  const screen = createCrashScreen();
  const sw = Math.min(w * 0.85, 3.2);
  const sh = sw * 0.5625;
  g.add(mesh(new THREE.BoxGeometry(sw + 0.14, sh + 0.14, 0.1), mat('#0b0a0f', { rough: 0.3, metal: 0.6 }), 0, 1.25 + sh / 2, -0.4));
  g.add(mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: screen.texture, toneMapped: false }), 0, 1.25 + sh / 2, -0.34));
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.25, 12), GOLD_MAT(), 0, 0.62, -0.42));
  g.add(mesh(new THREE.BoxGeometry(w * 0.8, 0.95, 0.5), DARK_WOOD(), 0, 0.475, 0.35));
  g.add(mesh(new THREE.BoxGeometry(w * 0.82, 0.04, 0.55), mat('#1a1430', { rough: 0.3 }), 0, 0.97, 0.35));
  const light = new THREE.PointLight('#e9c46a', 1.6, 4, 2);
  light.position.set(0, 1.6, 0.6);
  g.add(light);
  return { group: g, update: (_dt, t) => screen.draw(t) };
};

const diceTable: Builder = (w, d) => {
  const g = new THREE.Group();
  g.add(tableTop(w, d, 'rect', texMat(feltTexture('#5a1a2a', (ctx, cw, ch) => {
    ctx.strokeStyle = 'rgba(244,238,225,0.6)';
    ctx.lineWidth = 4;
    ctx.strokeRect(cw * 0.1, ch * 0.15, cw * 0.8, ch * 0.7);
    ctx.fillStyle = 'rgba(244,238,225,0.7)';
    ctx.font = '900 54px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('UNTER · ÜBER', cw / 2, ch * 0.55);
  }))));
  const faces = [1, 6, 2, 5, 3, 4].map((n) => new THREE.MeshStandardMaterial({ map: diceFaceTexture(n), roughness: 0.35 }));
  const dice = [0, 1].map((i) => {
    const m = mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), faces, -0.1 + i * 0.2, TABLE_H + 0.11, 0);
    g.add(m);
    return m;
  });
  const cup = mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.18, 20, 1, true), mat('#2a170b', { rough: 0.5 }), 0.6, TABLE_H + 0.15, 0.1);
  g.add(cup);
  let roll = 0;
  let timer = 0;
  return {
    group: g,
    update: (dt) => {
      timer += dt;
      if (timer > 5) {
        timer = 0;
        roll = 1.1;
      }
      if (roll > 0) {
        roll -= dt;
        dice.forEach((dm, i) => {
          dm.rotation.x += dt * (9 + i * 3);
          dm.rotation.z += dt * (7 + i * 2);
          dm.position.y = TABLE_H + 0.11 + Math.abs(Math.sin(roll * 9)) * 0.12 * roll;
        });
        if (roll <= 0)
          dice.forEach((dm) => {
            dm.rotation.x = Math.round(dm.rotation.x / (Math.PI / 2)) * (Math.PI / 2);
            dm.rotation.z = Math.round(dm.rotation.z / (Math.PI / 2)) * (Math.PI / 2);
            dm.position.y = TABLE_H + 0.11;
          });
      }
    },
  };
};

const minesTable: Builder = (w, d) => {
  const g = new THREE.Group();
  g.add(tableTop(w, d, 'rect', texMat(feltTexture('#3a1a1a'))));
  const board = mesh(new THREE.BoxGeometry(1.1, 0.04, 1.1), new THREE.MeshStandardMaterial({ map: minesGridTexture(), emissive: new THREE.Color('#ffffff'), emissiveMap: minesGridTexture(), emissiveIntensity: 0.35 }), 0, TABLE_H + 0.08, 0);
  g.add(board);
  const gem = mesh(new THREE.OctahedronGeometry(0.12), mat('#5ee1ff', { emissive: '#5ee1ff', emissiveIntensity: 0.9, rough: 0.1, metal: 0.2 }), 0.7, TABLE_H + 0.35, -0.2);
  g.add(gem);
  return {
    group: g,
    update: (dt, t) => {
      gem.rotation.y += dt * 1.5;
      gem.position.y = TABLE_H + 0.35 + Math.sin(t * 2) * 0.05;
    },
  };
};

const BUILDERS: Record<string, Builder> = {
  roulette: rouletteTable,
  blackjack: blackjackTable,
  hilo: hiloTable,
  coinflip: coinflipTable,
  slots: slotsBank,
  plinko: plinkoMachine,
  wheel: wheelStand,
  crash: crashStation,
  dice: diceTable,
  mines: minesTable,
};

export function buildTable(p: TablePlacement): TableModel {
  const w = p.w * S;
  const d = p.h * S;
  const model = BUILDERS[p.game](w, d, p);
  model.group.position.copy(to3(p.x, p.y));
  return model;
}

/** Velvet rope ring shown around locked tables. */
export function lockRing(p: TablePlacement) {
  const g = new THREE.Group();
  const w = p.w * S + 0.6;
  const d = p.h * S + 0.6;
  const corners = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ];
  corners.forEach(([x, z]) => {
    g.add(mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.95, 10), GOLD_MAT(), x, 0.475, z));
    g.add(mesh(new THREE.SphereGeometry(0.06, 12, 10), GOLD_MAT(), x, 0.98, z));
  });
  const rope = mat('#8f1c2e', { rough: 0.6 });
  for (let i = 0; i < 4; i++) {
    const [x1, z1] = corners[i];
    const [x2, z2] = corners[(i + 1) % 4];
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x1, 0.9, z1), new THREE.Vector3((x1 + x2) / 2, 0.68, (z1 + z2) / 2), new THREE.Vector3(x2, 0.9, z2));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.018, 6, false), rope));
  }
  g.position.copy(to3(p.x, p.y));
  return g;
}

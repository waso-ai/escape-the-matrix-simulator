import * as THREE from 'three';
import { WHEEL_COLORS, WHEEL_SEGMENTS } from '../shared/logic/wheel';
import { getTableDesign, type TableDesign } from '../shared/cosmetics';
import { crack } from '../world/cracks';
import { WHEEL_ORDER, colorOf } from '../shared/logic/roulette';

/** All textures are drawn procedurally on canvases — no image assets needed. */
export function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** A crack in the wall with the code shining through. */
export function crackTexture(seed: number) {
  return canvasTexture(512, 512, (ctx, w) => {
    const k = w / 100;
    const branches = crack(seed);
    const stroke = (color: string, width: number, blur = 0) => {
      ctx.strokeStyle = color;
      ctx.shadowColor = '#3dff8b';
      ctx.shadowBlur = blur;
      ctx.lineJoin = 'bevel';
      for (const b of branches) {
        ctx.lineWidth = b.width * k * width;
        ctx.beginPath();
        b.points.forEach(([x, y], i) => (i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k)));
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
    };
    stroke('rgba(61,255,139,0.35)', 2.6, 26);
    stroke('#010603', 1.7);
    // code glyphs inside the widest part
    ctx.fillStyle = '#6dffa8';
    ctx.font = `${3.2 * k}px "JetBrains Mono", monospace`;
    branches.forEach((b) => {
      if (b.width < 1) return;
      b.points.forEach(([x, y], i) => i % 2 === 0 && ctx.fillText('01アカサ7ナ'[(i + seed) % 7], x * k - 8, y * k + 6));
    });
  });
}

export const GOLD = '#e9c46a';
const SERIF = '"Cinzel", Georgia, serif';
const SANS = '"Manrope", system-ui, sans-serif';

export function carpetTexture(base: string, line: string, accent: string) {
  const t = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // subtle noise
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    ctx.strokeStyle = line;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w, h / 2);
    ctx.lineTo(w / 2, h);
    ctx.lineTo(0, h / 2);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = accent;
    for (const [x, y] of [[w / 2, h / 2], [0, 0], [w, 0], [0, h], [w, h]]) {
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function wallTexture() {
  const t = canvasTexture(256, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1a1018');
    g.addColorStop(1, '#2a1520');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(233,196,106,0.18)';
    ctx.fillRect(0, 0, 6, h);
    ctx.fillRect(w / 2 - 2, 0, 4, h);
    // damask-ish ornaments
    ctx.strokeStyle = 'rgba(233,196,106,0.10)';
    ctx.lineWidth = 2;
    for (let y = 40; y < h; y += 120) {
      ctx.beginPath();
      ctx.ellipse(w / 4, y, 26, 40, 0, 0, Math.PI * 2);
      ctx.ellipse((3 * w) / 4, y + 60, 26, 40, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(233,196,106,0.35)';
    ctx.fillRect(0, h - 70, w, 6);
    ctx.fillStyle = '#120a10';
    ctx.fillRect(0, h - 64, w, 64);
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Name plate shown above each table (sprite). */
export function signTexture(title: string, sub: string, state: 'open' | 'locked' | 'new') {
  return canvasTexture(640, 220, (ctx, w, h) => {
    const r = 36;
    ctx.beginPath();
    ctx.roundRect(8, 8, w - 16, h - 16, r);
    ctx.fillStyle = 'rgba(10,8,14,0.92)';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = state === 'locked' ? 'rgba(255,107,107,0.75)' : state === 'new' ? '#ffe4a0' : GOLD;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = state === 'locked' ? '#b9b2c2' : '#ffe4a0';
    ctx.font = `900 74px ${SERIF}`;
    ctx.fillText(title.toUpperCase(), w / 2, h * 0.42, w - 60);
    ctx.font = `700 34px ${SANS}`;
    ctx.fillStyle = state === 'locked' ? '#ff8a96' : state === 'new' ? '#ffe4a0' : '#9d96a8';
    ctx.fillText(sub, w / 2, h * 0.76, w - 60);
  });
}

export function nameTagTexture(name: string, color: string, title = '') {
  return canvasTexture(384, title ? 136 : 96, (ctx, w, h) => {
    ctx.beginPath();
    ctx.roundRect(4, 4, w - 8, h - 8, 40);
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = `800 46px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, w / 2, title ? 46 : h / 2 + 2, w - 30);
    if (title) {
      ctx.fillStyle = '#f4eee1';
      ctx.font = `600 32px ${SANS}`;
      ctx.fillText(title, w / 2, 96, w - 40);
    }
  });
}

/** Speech bubble over a partner (quick chat). */
export function bubbleTexture(text: string) {
  return canvasTexture(512, 112, (ctx, w, h) => {
    ctx.font = `800 46px ${SANS}`;
    const bw = Math.min(w - 8, ctx.measureText(text).width + 60);
    ctx.beginPath();
    ctx.roundRect((w - bw) / 2, 6, bw, h - 34, 30);
    ctx.moveTo(w / 2 - 16, h - 30);
    ctx.lineTo(w / 2, h - 6);
    ctx.lineTo(w / 2 + 16, h - 30);
    ctx.fillStyle = '#f4eee1';
    ctx.fill();
    ctx.fillStyle = '#16121c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, (h - 22) / 2, w - 40);
  });
}

/** Table design of the player; set before the casino is built. */
let design: TableDesign = getTableDesign('classic');
export function setTableDesign(id: string) {
  design = getTableDesign(id);
}

export function feltTexture(ownColor: string, draw?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, w = 512, h = 512) {
  return canvasTexture(w, h, (ctx) => {
    const color = design.felt ?? ownColor;
    const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.7);
    g.addColorStop(0, shade(color, 18));
    g.addColorStop(1, shade(color, design.code ? -5 : -25));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    if (design.code) {
      const cell = 20;
      ctx.font = `${cell - 4}px "JetBrains Mono", monospace`;
      for (let x = 0; x < w; x += cell) {
        const head = Math.random() * h;
        for (let y = cell; y < h; y += cell) {
          const d = (head - y + h) % h;
          ctx.fillStyle = `rgba(61,255,139,${Math.max(0.06, 0.5 - d / 300)})`;
          ctx.fillText('アカサタナハ01345789'[Math.floor(Math.random() * 14)], x, y);
        }
      }
    }
    for (let i = 0; i < 3000; i++) {
      ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
    }
    draw?.(ctx, w, h);
  });
}

function shade(hex: string, pct: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + (pct / 100) * 255)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

export function rouletteLayoutTexture() {
  return feltTexture(
    '#145a41',
    (ctx, w, h) => {
      ctx.strokeStyle = 'rgba(244,238,225,0.85)';
      ctx.lineWidth = 3;
      const x0 = w * 0.08;
      const y0 = h * 0.18;
      const cw = (w * 0.84) / 13;
      const ch = (h * 0.5) / 3;
      ctx.font = `800 ${Math.round(ch * 0.42)}px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let c = 0; c < 12; c++)
        for (let r = 0; r < 3; r++) {
          const n = c * 3 + (3 - r);
          const x = x0 + cw * (c + 1);
          const y = y0 + ch * r;
          ctx.fillStyle = colorOf(n) === 'red' ? '#c8283c' : '#16131b';
          ctx.fillRect(x + 3, y + 3, cw - 6, ch - 6);
          ctx.strokeRect(x, y, cw, ch);
          ctx.fillStyle = '#f4eee1';
          ctx.fillText(String(n), x + cw / 2, y + ch / 2);
        }
      ctx.fillStyle = '#11875a';
      ctx.fillRect(x0 + 3, y0 + 3, cw - 6, ch * 3 - 6);
      ctx.strokeRect(x0, y0, cw, ch * 3);
      ctx.fillStyle = '#f4eee1';
      ctx.fillText('0', x0 + cw / 2, y0 + ch * 1.5);
      ['1–12', '13–24', '25–36'].forEach((t, i) => {
        const x = x0 + cw * (1 + i * 4);
        ctx.strokeRect(x, y0 + ch * 3, cw * 4, ch * 0.7);
        ctx.fillText(t, x + cw * 2, y0 + ch * 3.35);
      });
    },
    1024,
    512,
  );
}

export function blackjackFeltTexture() {
  return feltTexture('#145a41', (ctx, w, h) => {
    ctx.strokeStyle = 'rgba(233,196,106,0.7)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.05, w * 0.42, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = 'rgba(233,196,106,0.75)';
    ctx.font = `900 34px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText('BLACKJACK PAYS 3 TO 2', w / 2, h * 0.58);
    ctx.font = `700 22px ${SANS}`;
    ctx.fillStyle = 'rgba(244,238,225,0.55)';
    ctx.fillText('Dealer must stand on all 17s', w / 2, h * 0.66);
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.25 + i * 0.125);
      const x = w / 2 + Math.cos(a) * w * 0.36;
      const y = h * 0.05 + Math.sin(a) * w * 0.36;
      ctx.strokeStyle = 'rgba(244,238,225,0.6)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

export function rouletteWheelTexture() {
  return canvasTexture(512, 512, (ctx, w) => {
    const c = w / 2;
    const n = WHEEL_ORDER.length;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2 - Math.PI / 2 - Math.PI / n;
      const a1 = a0 + (Math.PI * 2) / n;
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, c - 4, a0, a1);
      ctx.closePath();
      const col = colorOf(WHEEL_ORDER[i]);
      ctx.fillStyle = col === 'red' ? '#c8283c' : col === 'green' ? '#11875a' : '#17141c';
      ctx.fill();
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = '#3b2610';
    ctx.beginPath();
    ctx.arc(c, c, c * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 10;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * c * 0.5, c + Math.sin(a) * c * 0.5);
      ctx.lineTo(c - Math.cos(a) * c * 0.5, c - Math.sin(a) * c * 0.5);
      ctx.stroke();
    }
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(c, c, 26, 0, Math.PI * 2);
    ctx.fill();
  });
}

export function fortuneWheelTexture() {
  return canvasTexture(1024, 1024, (ctx, w) => {
    const c = w / 2;
    const n = WHEEL_SEGMENTS.length;
    ctx.font = `800 34px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2 - Math.PI / 2 - Math.PI / n;
      const a1 = a0 + (Math.PI * 2) / n;
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, c - 20, a0, a1);
      ctx.closePath();
      const v = WHEEL_SEGMENTS[i];
      ctx.fillStyle = WHEEL_COLORS[v];
      ctx.fill();
      ctx.strokeStyle = '#0b0a0f';
      ctx.lineWidth = 3;
      ctx.stroke();
      const mid = (a0 + a1) / 2;
      ctx.save();
      ctx.translate(c + Math.cos(mid) * c * 0.8, c + Math.sin(mid) * c * 0.8);
      ctx.rotate(mid + Math.PI / 2);
      ctx.fillStyle = v === 23 ? '#2a1a05' : '#f4eee1';
      ctx.fillText(String(v), 0, 0);
      ctx.restore();
    }
    ctx.lineWidth = 18;
    ctx.strokeStyle = GOLD;
    ctx.beginPath();
    ctx.arc(c, c, c - 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#14111a';
    ctx.beginPath();
    ctx.arc(c, c, c * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = '#ffe4a0';
    ctx.font = `900 64px ${SERIF}`;
    ctx.fillText('★', c, c);
  });
}

const SUIT_RED = new Set(['♥', '♦']);
export function cardTexture(rank: string, suit: string) {
  return canvasTexture(256, 360, (ctx, w, h) => {
    ctx.fillStyle = '#fbf7ee';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 22);
    ctx.fill();
    ctx.strokeStyle = '#cbbd9a';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = SUIT_RED.has(suit) ? '#c8283c' : '#16131b';
    ctx.font = `900 64px ${SERIF}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(rank, 18, 14);
    ctx.font = '56px serif';
    ctx.fillText(suit, 20, 80);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '150px serif';
    ctx.fillText(suit, w / 2, h / 2 + 20);
  });
}

export function cardBackTexture() {
  return canvasTexture(256, 360, (ctx, w, h) => {
    ctx.fillStyle = '#1a0f24';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 22);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 6;
    ctx.strokeRect(16, 16, w - 32, h - 32);
    ctx.strokeStyle = 'rgba(233,196,106,0.35)';
    ctx.lineWidth = 3;
    for (let i = -h; i < w + h; i += 22) {
      ctx.beginPath();
      ctx.moveTo(i, 16);
      ctx.lineTo(i + h, h - 16);
      ctx.moveTo(i + h, 16);
      ctx.lineTo(i, h - 16);
      ctx.stroke();
    }
    ctx.fillStyle = GOLD;
    ctx.font = `900 54px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EM', w / 2, h / 2);
  });
}

export function diceFaceTexture(n: number) {
  return canvasTexture(128, 128, (ctx, w) => {
    ctx.fillStyle = '#c8283c';
    ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = '#fbf7ee';
    const p = (x: number, y: number) => {
      ctx.beginPath();
      ctx.arc(x * w, y * w, w * 0.09, 0, Math.PI * 2);
      ctx.fill();
    };
    const L = 0.27;
    const M = 0.5;
    const R = 0.73;
    const map: Record<number, [number, number][]> = {
      1: [[M, M]],
      2: [[L, L], [R, R]],
      3: [[L, L], [M, M], [R, R]],
      4: [[L, L], [R, L], [L, R], [R, R]],
      5: [[L, L], [R, L], [M, M], [L, R], [R, R]],
      6: [[L, L], [R, L], [L, M], [R, M], [L, R], [R, R]],
    };
    map[n].forEach(([x, y]) => p(x, y));
  });
}

/** Tall strip of slot symbols; scrolled via texture offset to "spin" the reels. */
export function slotStripTexture() {
  const symbols: [string, string][] = [
    ['7', '#ff3b52'],
    ['♦', '#5ee1ff'],
    ['♣', '#4fe39a'],
    ['★', '#ffe4a0'],
    ['♥', '#ff4d6a'],
    ['BAR', '#f2b33d'],
    ['♛', '#ffe4a0'],
    ['🍒', '#ff4d6a'],
  ];
  const t = canvasTexture(128, 128 * symbols.length, (ctx, w) => {
    ctx.fillStyle = '#f4eee1';
    ctx.fillRect(0, 0, w, w * symbols.length);
    symbols.forEach(([s, c], i) => {
      ctx.fillStyle = c;
      ctx.font = s === 'BAR' ? `900 38px ${SANS}` : `900 84px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s, w / 2, i * w + w / 2 + 4);
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      ctx.fillRect(0, i * w, w, 2);
    });
  });
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 3 / symbols.length);
  return t;
}

export function minesGridTexture() {
  return canvasTexture(512, 512, (ctx, w) => {
    ctx.fillStyle = '#1b1722';
    ctx.fillRect(0, 0, w, w);
    const cell = w / 5;
    const gems = new Set([1, 7, 8, 13, 19]);
    const mines = new Set([11]);
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 5; c++) {
        const i = r * 5 + c;
        ctx.fillStyle = gems.has(i) ? 'rgba(79,227,154,0.25)' : mines.has(i) ? 'rgba(255,107,107,0.3)' : '#2a2433';
        ctx.beginPath();
        ctx.roundRect(c * cell + 8, r * cell + 8, cell - 16, cell - 16, 14);
        ctx.fill();
        ctx.strokeStyle = gems.has(i) ? '#4fe39a' : mines.has(i) ? '#ff6b6b' : '#463e52';
        ctx.lineWidth = 3;
        ctx.stroke();
        if (gems.has(i)) {
          ctx.fillStyle = '#5ee1ff';
          ctx.beginPath();
          const x = c * cell + cell / 2;
          const y = r * cell + cell / 2;
          ctx.moveTo(x, y - 26);
          ctx.lineTo(x + 24, y - 4);
          ctx.lineTo(x, y + 26);
          ctx.lineTo(x - 24, y - 4);
          ctx.fill();
        }
        if (mines.has(i)) {
          ctx.fillStyle = '#ff6b6b';
          ctx.beginPath();
          ctx.arc(c * cell + cell / 2, r * cell + cell / 2 + 4, 24, 0, Math.PI * 2);
          ctx.fill();
        }
      }
  });
}

/** Live-redrawn screen for the Crash display; call draw(t) each frame. */
export function createCrashScreen() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 360;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  let crashAt = 2 + Math.random() * 6;
  let start = 0;
  let last = -1;
  const draw = (time: number) => {
    if (time - last < 1 / 24) return; // ~24 fps is plenty for a screen in the room
    last = time;
    const t = time - start;
    const m = Math.exp(0.35 * t);
    const crashed = m >= crashAt;
    if (crashed && t > Math.log(crashAt) / 0.35 + 2) {
      start = time;
      crashAt = 1.3 + Math.random() * 8;
    }
    const shown = Math.min(m, crashAt);
    ctx.fillStyle = '#0b0912';
    ctx.fillRect(0, 0, 640, 360);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 90);
      ctx.lineTo(640, i * 90);
      ctx.stroke();
    }
    const tt = Math.min(t, Math.log(crashAt) / 0.35);
    const maxT = Math.max(4, tt * 1.15);
    const maxM = Math.max(2, shown * 1.25);
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const s = (tt * i) / 60;
      const x = (s / maxT) * 600 + 20;
      const y = 340 - ((Math.exp(0.35 * s) - 1) / (maxM - 1)) * 300;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    const col = crashed ? '#ff6b6b' : '#e9c46a';
    ctx.strokeStyle = col;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.font = `700 92px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`×${shown.toFixed(2).replace('.', ',')}`, 320, 150);
    ctx.font = `800 30px ${SANS}`;
    ctx.fillText(crashed ? 'ABGESTÜRZT' : 'CRASH', 320, 230);
    tex.needsUpdate = true;
  };
  draw(0);
  return { texture: tex, draw };
}

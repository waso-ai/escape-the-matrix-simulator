/** Cracks in the simulation: the closer you get to the exit, the more of them show up (2D map and 3D walls). */

/** Number of cracks per level index. */
export function crackCount(levelIndex: number): number {
  return [0, 0, 1, 3, 6, 9][levelIndex] ?? 12;
}

/** Opacity of the code rain behind the page per level index. */
export function rainOpacity(levelIndex: number): number {
  return [0, 0.05, 0.08, 0.12, 0.16, 0.2][levelIndex] ?? 0.22;
}

/** Small reproducible generator, so a crack always looks the same. */
function rand(seed: number) {
  let s = seed * 2654435761;
  return () => {
    s = (s ^ (s << 13)) >>> 0;
    s = (s ^ (s >>> 17)) >>> 0;
    s = (s ^ (s << 5)) >>> 0;
    return s / 0x1_0000_0000;
  };
}

export type Branch = { width: number; points: [number, number][] };

/** Jagged branches running out from the middle of a 100×100 field. */
export function crack(seed: number): Branch[] {
  const r = rand(seed + 1);
  const out: Branch[] = [];
  const grow = (x: number, y: number, angle: number, length: number, width: number) => {
    const points: [number, number][] = [[x, y]];
    const steps = Math.max(2, Math.round(length / 7));
    for (let i = 0; i < steps; i++) {
      angle += (r() - 0.5) * 1.1;
      x += Math.cos(angle) * (length / steps);
      y += Math.sin(angle) * (length / steps);
      points.push([x, y]);
      if (width > 0.6 && r() < 0.35) grow(x, y, angle + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.7), length * 0.4, width * 0.5);
    }
    out.push({ width, points });
  };
  const arms = 3 + Math.floor(r() * 2);
  const turn = r() * Math.PI * 2;
  for (let i = 0; i < arms; i++) grow(50, 50, turn + (i / arms) * Math.PI * 2 + (r() - 0.5) * 0.5, 30 + r() * 16, 1.6);
  return out;
}

export const branchPath = (b: Branch) => b.points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

/**
 * Tiny synthesized sound effects via Web Audio — no audio files needed.
 */
let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(value: boolean) {
  enabled = value;
}

function audio(): AudioContext | null {
  if (!enabled) return null;
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, duration: number, opts: { type?: OscillatorType; gain?: number; delay?: number; slide?: number } = {}) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + (opts.delay ?? 0);
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (opts.slide) osc.frequency.exponentialRampToValueAtTime(opts.slide, t + duration);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(opts.gain ?? 0.08, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(g).connect(ac.destination);
  osc.start(t);
  osc.stop(t + duration + 0.02);
}

export const sfx = {
  click: () => tone(660, 0.06, { type: 'triangle', gain: 0.04 }),
  chip: () => {
    tone(1800, 0.05, { type: 'square', gain: 0.025 });
    tone(2400, 0.04, { type: 'square', gain: 0.02, delay: 0.02 });
  },
  tick: () => tone(1200, 0.03, { type: 'square', gain: 0.015 }),
  card: () => tone(300, 0.08, { type: 'triangle', gain: 0.05, slide: 120 }),
  spin: () => tone(220, 0.5, { type: 'sawtooth', gain: 0.025, slide: 440 }),
  reelStop: () => tone(180, 0.09, { type: 'triangle', gain: 0.06 }),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', gain: 0.06, delay: i * 0.08 })),
  bigWin: () =>
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.25, { type: 'triangle', gain: 0.07, delay: i * 0.07 })),
  lose: () => tone(240, 0.35, { type: 'sine', gain: 0.06, slide: 110 }),
  push: () => tone(440, 0.15, { type: 'sine', gain: 0.05 }),
  glitch: () => {
    [90, 1400, 60, 900].forEach((f, i) => tone(f, 0.07, { type: 'square', gain: 0.03, delay: i * 0.05, slide: f * 0.4 }));
  },
  levelUp: () =>
    [392, 523, 659, 784, 1047, 1319].forEach((f, i) => {
      tone(f, 0.4, { type: 'triangle', gain: 0.07, delay: i * 0.11 });
      tone(f * 2, 0.3, { type: 'sine', gain: 0.025, delay: i * 0.11 + 0.02 });
    }),
};

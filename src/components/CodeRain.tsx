import { useEffect, useRef } from 'react';

const GLYPHS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789♠♥♦♣';
const CELL = 18;

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Falling green code on a canvas. Draws ~15 times a second and rests while the page is hidden. */
export function CodeRain({ opacity, className = '' }: { opacity: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const on = opacity > 0;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!on || !canvas || !ctx) return;
    let drops: number[] = [];
    const resize = () => {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
      const cols = Math.ceil(canvas.width / CELL);
      drops = Array.from({ length: cols }, () => Math.floor((Math.random() * 2 - 1) * (canvas.height / CELL)));
    };
    const draw = () => {
      if (document.hidden) return;
      ctx.globalCompositeOperation = 'destination-out'; // fade to transparent instead of black
      ctx.fillStyle = 'rgb(0 0 0 / 0.09)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.font = `${CELL - 4}px "JetBrains Mono", monospace`;
      drops.forEach((row, i) => {
        const glyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        ctx.fillStyle = '#2fbf6b';
        ctx.fillText(glyph(), i * CELL, (row - 1) * CELL);
        ctx.fillStyle = '#b8ffd2';
        ctx.fillText(glyph(), i * CELL, row * CELL);
        drops[i] = row * CELL > canvas.height && Math.random() > 0.96 ? -Math.floor(Math.random() * 12) : row + 1;
      });
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    if (reduced()) {
      for (let i = 0; i < 40; i++) draw();
      return () => ro.disconnect();
    }
    const id = window.setInterval(draw, 66);
    return () => {
      window.clearInterval(id);
      ro.disconnect();
    };
  }, [on]);

  if (!on) return null;
  return <canvas ref={ref} aria-hidden className={`pointer-events-none h-full w-full transition-opacity duration-1000 ${className}`} style={{ opacity }} />;
}

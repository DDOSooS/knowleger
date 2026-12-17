import { useEffect, useRef } from "react";

const COLORS = ["#52dd8c", "#8ff0b6", "#fcd34d", "#f43f5e", "#38bdf8", "#ffffff"];

// Canvas confetti, no library. Starts after `delayMs`, stops after `durationMs`.
// Nothing is drawn when the user prefers reduced motion.
// `contained` keeps it inside the nearest positioned parent (the stage preview).
export default function Confetti({ delayMs = 0, durationMs = 8000, count = 160, contained = false }) {
  const ref = useRef(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const canvas = ref.current;
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;
    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const spawn = () => ({
      x: Math.random() * width,
      y: -20 - Math.random() * height * 0.5,
      vx: (Math.random() - 0.5) * 3,
      vy: 2 + Math.random() * 3,
      size: 6 + Math.random() * 6,
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    });
    const pieces = Array.from({ length: count }, spawn);

    let start = null;
    let frame = 0;
    const draw = (t) => {
      if (start === null) start = t;
      const elapsed = t - start - delayMs;
      ctx.clearRect(0, 0, width, height);
      if (elapsed >= durationMs) return;
      if (elapsed >= 0) {
        const fading = elapsed > durationMs - 1500;
        for (const p of pieces) {
          p.x += p.vx;
          p.y += p.vy;
          p.vy = Math.min(p.vy + 0.05, 6);
          p.angle += p.spin;
          if (p.y > height + 20 && !fading) Object.assign(p, spawn(), { y: -20 });
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = fading ? Math.max(0, (durationMs - elapsed) / 1500) : 1;
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          ctx.restore();
        }
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [delayMs, durationMs, count]);

  return <canvas ref={ref} className={`pointer-events-none ${contained ? "absolute" : "fixed"} inset-0 z-50 h-full w-full`} aria-hidden="true" />;
}

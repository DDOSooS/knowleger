import { useServerClock } from "../lib/api.js";
import { secondsLeft } from "../lib/format.js";

// A ring that empties until `endsAt` (server time), with the seconds left inside.
export default function CountdownRing({ endsAt, totalMs, className = "size-40", textClass = "text-6xl", min = 1 }) {
  const now = useServerClock(true, 100);
  const share = Math.min(1, Math.max(0, (endsAt - now) / totalMs));
  const n = Math.max(min, secondsLeft(endsAt, now));
  const circumference = 2 * Math.PI * 44;
  return (
    <div className={`relative grid place-items-center ${className}`} role="timer" aria-live="off">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r="44" fill="none" strokeWidth="7" className="stroke-night-700" />
        <circle
          cx="50"
          cy="50"
          r="44"
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - share)}
          className="stroke-leaf-400 transition-[stroke-dashoffset] duration-100 ease-linear motion-reduce:transition-none"
        />
      </svg>
      <span key={n} className={`relative animate-pop leading-none font-black tabular-nums motion-reduce:animate-none ${textClass}`}>
        {n}
      </span>
    </div>
  );
}

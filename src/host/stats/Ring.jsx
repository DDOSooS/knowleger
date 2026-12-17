import { tone } from "./tone.js";

// A small progress ring for a fraction (0 to 1), colored by tone(). null draws an empty ring.
export default function Ring({ value, className = "size-10", width = 6 }) {
  const r = 50 - width;
  const circumference = 2 * Math.PI * r;
  const share = value === null || value === undefined ? 0 : Math.min(1, Math.max(0, value));
  return (
    <svg viewBox="0 0 100 100" className={`shrink-0 -rotate-90 ${className}`} aria-hidden="true">
      <circle cx="50" cy="50" r={r} fill="none" strokeWidth={width * 2} className="stroke-night-700" />
      <circle
        cx="50"
        cy="50"
        r={r}
        fill="none"
        strokeWidth={width * 2}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - share)}
        className={`transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none ${tone(value)}`}
      />
    </svg>
  );
}

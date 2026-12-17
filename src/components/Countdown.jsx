import { useServerClock } from "../lib/api.js";
import { secondsLeft } from "../lib/format.js";

const VARIANTS = {
  // Phone: green pill, red under 10 s.
  pill: (urgent) =>
    `inline-flex min-w-16 justify-center rounded-full px-3 py-1 text-lg font-extrabold ${urgent ? "bg-red-500 text-white" : "bg-leaf-400 text-night-950"}`,
  // Projector: big number.
  big: (urgent) => `font-black ${urgent ? "text-red-400" : "text-leaf-400"}`,
};

// Uses the server clock, so every screen shows the same second.
export default function Countdown({ deadline, variant = "pill", className = "", suffix = "" }) {
  const now = useServerClock(true, 200);
  const s = secondsLeft(deadline, now);
  return (
    <span className={`tabular-nums ${VARIANTS[variant](s <= 10)} ${className}`} role="timer" aria-live="off">
      {s}
      {suffix}
    </span>
  );
}

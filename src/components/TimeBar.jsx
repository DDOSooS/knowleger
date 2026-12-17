import { useServerClock } from "../lib/api.js";

// Shrinks from full to empty between the question start and its deadline.
export default function TimeBar({ deadline, seconds, className = "" }) {
  const now = useServerClock(true, 200);
  const left = Math.min(1, Math.max(0, (deadline - now) / (seconds * 1000)));
  const urgent = deadline - now <= 10_000;
  return (
    <div className={`overflow-hidden rounded-full bg-white/10 ${className}`} aria-hidden="true">
      <div
        className={`h-full rounded-full transition-[width] duration-200 ease-linear motion-reduce:transition-none ${urgent ? "bg-red-500" : "bg-leaf-400"}`}
        style={{ width: `${left * 100}%` }}
      />
    </div>
  );
}

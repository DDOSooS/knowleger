import { LogoMark } from "../components/Logo.jsx";
import { formatNumber } from "../lib/format.js";

const SHOWS_PROGRESS = new Set(["question", "reveal", "top3"]);

export default function TopBar({ me, state }) {
  return (
    <header className="flex items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
      <span className="flex min-w-0 items-center gap-2 text-sm font-bold">
        <LogoMark className="h-4 w-6 shrink-0" />
        <span className="truncate">{me.name}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2 text-sm font-bold tabular-nums">
        {state && SHOWS_PROGRESS.has(state.phase) && state.q > 0 && (
          <span className="rounded-full bg-night-800 px-3 py-1.5 text-night-200 ring-1 ring-white/5">
            {state.q}/{state.total}
          </span>
        )}
        <span className="rounded-full bg-night-800 px-3 py-1.5 ring-1 ring-white/5">{formatNumber(me.score)} pts</span>
      </span>
    </header>
  );
}

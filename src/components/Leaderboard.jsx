import Avatar from "./Avatar.jsx";
import { formatNumber } from "../lib/format.js";

// Top rows with rank, name and score. `highlight` is the player's own name (phone):
// that row turns green. The "stage" variant is the projector table (dashboard): rows
// slide in, with a place badge and a score bar relative to the leader.
export default function Leaderboard({ rows, highlight = null, variant = "phone" }) {
  if (variant === "stage") return <StageBoard rows={rows} />;
  return (
    <ol className="space-y-2">
      {rows.map((row) => {
        const me = highlight !== null && row.name === highlight;
        return (
          <li
            key={row.rank}
            className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${me ? "bg-leaf-400 text-night-950" : "bg-night-850 ring-1 ring-white/5"}`}
          >
            <Avatar name={row.name} className="size-10 rounded-full text-sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">
                {row.name}
                {me && " (me)"}
              </span>
              <span className={`block text-sm font-semibold tabular-nums ${me ? "text-night-900" : "text-night-300"}`}>{formatNumber(row.score)} pts</span>
            </span>
            <span
              className={`grid size-9 shrink-0 place-items-center rounded-full text-base font-black tabular-nums ring-2 ${me ? "ring-night-950/60" : "ring-white/15"}`}
            >
              {row.rank}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const MEDALS = ["bg-leaf-400 text-night-950", "bg-slate-200 text-night-950", "bg-orange-300 text-night-950"];

function StageBoard({ rows }) {
  const leader = Math.max(1, rows[0]?.score ?? 1);
  return (
    <div>
      <div className="grid grid-cols-[7cqw_minmax(0,1fr)_auto] px-[1.6cqw] pb-[0.6cqw] text-[1.1cqw] font-bold text-night-300" aria-hidden="true">
        <span>Place</span>
        <span>Name</span>
        <span>Points</span>
      </div>
      <ol className="space-y-[0.8cqw]">
        {rows.map((row, i) => (
          <li
            key={row.rank}
            className="relative grid animate-slide-in grid-cols-[7cqw_minmax(0,1fr)_auto] items-center overflow-hidden rounded-[1.4cqw] bg-night-850 px-[1.6cqw] py-[1.1cqw] ring-1 ring-white/5 motion-reduce:animate-none"
            style={{ animationDelay: `${i * 250}ms` }}
          >
            <div
              className={`absolute inset-y-0 left-0 bg-linear-to-r ${i === 0 ? "from-leaf-400/5 to-leaf-400/25" : "from-white/0 to-white/5"}`}
              style={{ width: `${(row.score / leader) * 100}%` }}
              aria-hidden="true"
            />
            <span className={`relative grid size-[3.6cqw] place-items-center rounded-full text-[2cqw] font-black tabular-nums ${MEDALS[row.rank - 1] ?? "bg-night-700"}`}>
              {row.rank}
            </span>
            <span className="relative flex min-w-0 items-center gap-[1.2cqw]">
              <Avatar name={row.name} className="size-[3.6cqw] rounded-full text-[1.4cqw]" />
              <span className="truncate text-[2.6cqw] font-bold">{row.name}</span>
            </span>
            <span className="relative text-[2.8cqw] font-black tabular-nums">{formatNumber(row.score)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

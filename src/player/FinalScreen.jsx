import Avatar from "../components/Avatar.jsx";
import Confetti from "../components/Confetti.jsx";
import Leaderboard from "../components/Leaderboard.jsx";
import { formatNumber, ordinal } from "../lib/format.js";

const PODIUM = {
  1: { size: "size-24 text-2xl", ring: "ring-leaf-400", badge: "bg-leaf-400 text-night-950", lift: "" },
  2: { size: "size-16 text-lg", ring: "ring-slate-200", badge: "bg-slate-200 text-night-950", lift: "mt-8" },
  3: { size: "size-16 text-lg", ring: "ring-orange-300", badge: "bg-orange-300 text-night-950", lift: "mt-8" },
};

// P9
export default function FinalScreen({ state }) {
  const { me, top3, playerCount } = state;
  const rank = me.rank;
  const title = !rank ? "Thanks for playing!" : rank === 1 ? "Champion!" : rank <= 3 ? "On the podium!" : `You finished ${ordinal(rank)}`;
  const byRank = Object.fromEntries(top3.map((row) => [row.rank, row]));
  return (
    <div className="flex flex-1 flex-col justify-center gap-6 px-5 pb-10 text-center">
      {rank && rank <= 3 && <Confetti />}
      <div>
        <h1 className="text-3xl font-black">{title}</h1>
        <p className="mt-1 text-night-300">
          {formatNumber(me.score)} points{rank ? ` · ${ordinal(rank)} of ${formatNumber(playerCount)}` : ""}
        </p>
      </div>
      <ol className="flex items-start justify-center gap-5" aria-label="Podium">
        {[2, 1, 3].map((place) => {
          const row = byRank[place];
          if (!row) return null;
          const look = PODIUM[place];
          return (
            <li key={place} className={`flex w-24 flex-col items-center ${look.lift}`}>
              <span className={`z-10 -mb-3 grid size-7 place-items-center rounded-full text-sm font-black ${look.badge}`}>{place}</span>
              <Avatar name={row.name} className={`${look.size} rounded-full ring-4 ${look.ring}`} />
              <span className="mt-2 w-full truncate text-sm font-bold">{row.name}</span>
              <span className="text-sm font-black text-leaf-300 tabular-nums">{formatNumber(row.score)}</span>
            </li>
          );
        })}
      </ol>
      <div className="text-left">
        <Leaderboard rows={top3} highlight={me.name} />
      </div>
    </div>
  );
}

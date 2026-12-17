import { formatNumber, ordinal } from "../lib/format.js";
import Leaderboard from "../components/Leaderboard.jsx";

// P8
export default function Top3Screen({ state }) {
  const { me, top3, q, total } = state;
  return (
    <div className="flex flex-1 flex-col justify-center gap-5 px-5 pb-10">
      <h1 className="text-center text-3xl font-black">Top 3</h1>
      <Leaderboard rows={top3} highlight={me.name} />
      {me.rank && (
        <p className="text-center text-lg font-semibold">
          You are {ordinal(me.rank)} with {formatNumber(me.score)} points.
        </p>
      )}
      <p className="mx-auto rounded-full bg-night-800 px-4 py-1.5 text-center text-sm font-semibold text-night-300 ring-1 ring-white/5">
        Next: question {q + 1} of {total}
      </p>
    </div>
  );
}

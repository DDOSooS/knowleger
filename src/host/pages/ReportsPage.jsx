import { dateTime, duration, formatNumber, percent, plural } from "../../lib/format.js";
import Link from "../Link.jsx";
import { navigate } from "../router.js";
import Ring from "../stats/Ring.jsx";
import KpiBand from "../stats/KpiBand.jsx";
import { useReports } from "../useReports.js";

function average(list, key) {
  const values = list.map((r) => r[key]).filter((v) => v !== null && v !== undefined);
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

// Every finished game, newest first, with totals across games.
export default function ReportsPage({ token, reportsKey }) {
  const [{ reports, error }] = useReports(token, reportsKey);
  const list = reports ?? [];
  const totals = [
    { label: "Games played", value: formatNumber(list.length), hint: "Saved when a game reaches the final results" },
    { label: "Players", value: formatNumber(list.reduce((sum, r) => sum + r.players, 0)), hint: "Across all games" },
    { label: "Avg accuracy", ring: average(list, "accuracy"), value: percent(average(list, "accuracy")), hint: "Correct answers of all expected" },
    { label: "Avg participation", ring: average(list, "participation"), value: percent(average(list, "participation")), hint: "Questions answered" },
    { label: "Avg answer time", value: duration(average(list, "avgMs")), hint: "Time to pick an answer" },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-8 py-7">
      <header>
        <h1 className="text-3xl font-black">Reports</h1>
        <p className="mt-1 text-night-300">The results of every finished game: scores, accuracy, and each player's answers.</p>
      </header>
      <KpiBand items={totals} />
      {error && (
        <p role="alert" className="rounded-2xl bg-rose-500/10 p-4 text-rose-200 ring-1 ring-rose-400/30">
          {error}
        </p>
      )}
      {reports === null && !error ? (
        <p className="text-night-300">Loading…</p>
      ) : list.length === 0 ? (
        <p className="rounded-3xl bg-night-850 p-8 text-center text-night-300 ring-1 ring-white/5">
          No finished games yet. A report appears here when a game reaches the final results.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-3xl bg-night-850 ring-1 ring-white/5">
          <table className="w-full min-w-max text-sm">
            <thead>
              <tr className="border-b border-white/5 bg-night-800/60 text-left text-xs font-bold text-night-300">
                <th scope="col" className="py-3 pl-5">
                  Quiz
                </th>
                <th scope="col" className="py-3 pr-4">
                  Played
                </th>
                <th scope="col" className="py-3 pr-4 text-right">
                  Players
                </th>
                <th scope="col" className="py-3 pr-4">
                  Accuracy
                </th>
                <th scope="col" className="py-3 pr-4 text-right">
                  Avg score
                </th>
                <th scope="col" className="py-3 pr-5">
                  Winner
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr
                  key={r.id}
                  className="cursor-pointer border-b border-white/5 last:border-0 hover:bg-night-800/50"
                  onClick={() => navigate(`/host/reports/${r.id}`)}
                >
                  <td className="py-3 pl-5">
                    <Link to={`/host/reports/${r.id}`} className="font-bold hover:text-leaf-300" onClick={(e) => e.stopPropagation()}>
                      {r.quizTitle}
                    </Link>
                    <span className="block text-xs text-night-300">{plural(r.questions, "question")}</span>
                  </td>
                  <td className="py-3 pr-4 text-night-200">{dateTime(r.startedAt)}</td>
                  <td className="py-3 pr-4 text-right font-semibold tabular-nums">{formatNumber(r.players)}</td>
                  <td className="py-3 pr-4">
                    <span className="flex items-center gap-2 font-bold tabular-nums">
                      <Ring value={r.accuracy} className="size-6" width={9} />
                      {percent(r.accuracy)}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-right tabular-nums">{formatNumber(r.avgScore)}</td>
                  <td className="py-3 pr-5">{r.winner ? `${r.winner.name} · ${formatNumber(r.winner.score)}` : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

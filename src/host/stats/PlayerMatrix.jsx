import { useMemo, useState } from "react";
import Avatar from "../../components/Avatar.jsx";
import { LETTERS, duration, formatNumber, percent } from "../../lib/format.js";
import { playerKpis, questionAccuracy } from "../../../shared/kpis.js";
import { FIELD, MEDALS } from "../buttons.js";
import { TEXT_TONE, tone } from "./tone.js";

const SORTS = {
  rank: (a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.name.localeCompare(b.name),
  name: (a, b) => a.name.localeCompare(b.name),
  accuracy: (a, b) => (b.k.accuracy ?? -1) - (a.k.accuracy ?? -1) || (a.rank ?? Infinity) - (b.rank ?? Infinity),
};

function Cell({ cell, q }) {
  if (!cell) return <span className="text-night-600" title={`Q${q}: joined later`} aria-label="Joined later">·</span>;
  if (cell.choice === null) {
    return (
      <span className="grid size-7 place-items-center rounded-full bg-night-700 text-sm font-black text-night-300" title={`Q${q}: no answer`} aria-label="No answer">
        –
      </span>
    );
  }
  const title = `Q${q}: ${LETTERS[cell.choice]} · ${duration(cell.ms)} · ${formatNumber(cell.points)} pts`;
  return cell.correct ? (
    <span className="grid size-7 place-items-center rounded-full bg-leaf-400 text-sm font-black text-night-950" title={title} aria-label={`Correct, ${title}`}>
      ✓
    </span>
  ) : (
    <span className="grid size-7 place-items-center rounded-full bg-rose-400 text-sm font-black text-night-950" title={title} aria-label={`Wrong, ${title}`}>
      ✕
    </span>
  );
}

/**
 * Players × questions: place, points, correct answers, accuracy, average time, then
 * a cell per question (✓ correct, ✕ wrong, – no answer, · joined later).
 * `players`: [{ pid, name, score, rank }]; `questions`: question records.
 */
export default function PlayerMatrix({ players, questions, onRemove = null, empty = "No players yet." }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("rank");
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return players
      .map((p) => ({ ...p, k: playerKpis(p.pid, questions) }))
      .filter((p) => !q || p.name.toLowerCase().includes(q))
      .sort(SORTS[sort]);
  }, [players, questions, query, sort]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="sr-only" htmlFor="player-search">
          Search players
        </label>
        <input id="player-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search players…" className={`${FIELD} max-w-xs rounded-full px-4`} />
        <label className="ml-auto flex items-center gap-2 text-sm font-semibold whitespace-nowrap text-night-300">
          Sort by
          <select value={sort} onChange={(e) => setSort(e.target.value)} className={`${FIELD} w-auto rounded-full py-1.5 [&>option]:bg-night-900`}>
            <option value="rank">Place</option>
            <option value="name">Name</option>
            <option value="accuracy">Accuracy</option>
          </select>
        </label>
      </div>

      {players.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-night-850 p-6 text-center text-night-300 ring-1 ring-white/5">{empty}</p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-3xl bg-night-850 ring-1 ring-white/5">
          <table className="w-full min-w-max text-sm">
            <thead>
              <tr className="border-b border-white/5 bg-night-800/60 text-left text-xs font-bold text-night-300">
                <th scope="col" className="w-14 py-3 pl-5">
                  Place
                </th>
                <th scope="col" className="py-3 pr-4">
                  Player
                </th>
                <th scope="col" className="py-3 pr-4 text-right">
                  Points
                </th>
                <th scope="col" className="py-3 pr-4 text-right">
                  Correct
                </th>
                <th scope="col" className="py-3 pr-4 text-right">
                  Accuracy
                </th>
                <th scope="col" className="py-3 pr-5 text-right">
                  Avg time
                </th>
                {questions.map((q) => {
                  const acc = questionAccuracy(q);
                  return (
                    <th key={q.q} scope="col" className="px-2 py-3 text-center whitespace-nowrap">
                      Q{q.q} <span className={`ml-0.5 rounded-full bg-night-700 px-1.5 py-0.5 ${TEXT_TONE[tone(acc)]}`}>{percent(acc)}</span>
                    </th>
                  );
                })}
                {onRemove && (
                  <th scope="col" className="pr-4">
                    <span className="sr-only">Remove</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.pid} className="border-b border-white/5 last:border-0 hover:bg-night-800/40">
                  <td className="py-2.5 pl-5">
                    <span className={`inline-grid size-7 place-items-center rounded-full text-xs font-black tabular-nums ${MEDALS[p.rank] ?? "text-night-300"}`}>{p.rank ?? "–"}</span>
                  </td>
                  <td className="py-2.5 pr-4">
                    <span className="flex items-center gap-2.5">
                      <Avatar name={p.name} className="size-8 rounded-full text-[11px]" />
                      <span className="max-w-44 truncate font-semibold">{p.name}</span>
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 text-right font-bold tabular-nums">{formatNumber(p.score)}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">
                    {p.k.correct}
                    <span className="text-night-300">/{p.k.asked}</span>
                  </td>
                  <td className={`py-2.5 pr-4 text-right font-bold tabular-nums ${TEXT_TONE[tone(p.k.accuracy)]}`}>{percent(p.k.accuracy)}</td>
                  <td className="py-2.5 pr-5 text-right text-night-200 tabular-nums">{duration(p.k.avgMs)}</td>
                  {p.k.cells.map((cell, i) => (
                    <td key={questions[i].q} className="px-2 py-2.5">
                      <span className="flex justify-center">
                        <Cell cell={cell} q={questions[i].q} />
                      </span>
                    </td>
                  ))}
                  {onRemove && (
                    <td className="pr-4 text-right">
                      <button type="button" onClick={() => onRemove(p)} className="rounded-full px-2.5 py-1 text-xs font-semibold text-night-300 hover:bg-rose-500/20 hover:text-rose-200">
                        Remove
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="p-6 text-center text-night-300">No player matches "{query}".</p>}
        </div>
      )}
    </div>
  );
}

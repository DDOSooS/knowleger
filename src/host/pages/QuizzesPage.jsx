import { useMemo, useState } from "react";
import { request } from "../../lib/api.js";
import { dateTime, formatNumber, percent } from "../../lib/format.js";
import Link from "../Link.jsx";
import { useReports } from "../useReports.js";
import { LINK, PRIMARY, SECONDARY } from "../buttons.js";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "mine", label: "Yours" },
  { id: "builtIn", label: "Built-in" },
];

// Plays, average accuracy and last play per quiz, from the reports.
function playStats(reports) {
  const byQuiz = {};
  for (const r of reports ?? []) {
    const s = (byQuiz[r.quizId] ??= { plays: 0, accuracySum: 0, accuracyN: 0, last: 0 });
    s.plays += 1;
    if (r.accuracy !== null) {
      s.accuracySum += r.accuracy;
      s.accuracyN += 1;
    }
    s.last = Math.max(s.last, r.startedAt);
  }
  return byQuiz;
}

// H3: every quiz as a card. Select one for the next game; create, edit, duplicate,
// delete. Importing and exporting files is on the Dev tools page.
export default function QuizzesPage({ view, token, act, onEdit, onChanged, reportsKey }) {
  const [filter, setFilter] = useState("all");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [{ reports }] = useReports(token, reportsKey);
  const plays = useMemo(() => playStats(reports), [reports]);
  const lobby = view.phase === "lobby";
  const shown = view.quizzes.filter((q) => filter === "all" || (filter === "mine" ? !q.builtIn : q.builtIn));

  async function remove(quiz) {
    if (!window.confirm(`Delete "${quiz.title}"? This can't be undone.`)) return;
    setBusy(true);
    try {
      await request(`host/quiz?id=${encodeURIComponent(quiz.id)}`, { method: "DELETE", token });
      setStatus(`Deleted "${quiz.title}".`);
      onChanged();
    } catch (err) {
      setStatus(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-8 py-7">
      <header className="flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-black">Quizzes</h1>
          <p className="mt-1 text-night-300">Create and edit the quizzes you play. Built-in quizzes are read-only: duplicate one to change it.</p>
        </div>
        <Link to="/host/dev" className={SECONDARY}>
          Import .json
        </Link>
        <button type="button" className={PRIMARY} onClick={() => onEdit({ mode: "new" })}>
          New quiz
        </button>
      </header>

      <div className="mt-6 flex flex-wrap items-center gap-2" role="group" aria-label="Show">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`rounded-full px-4 py-1.5 text-sm font-bold ring-1 transition motion-reduce:transition-none ${filter === f.id ? "bg-leaf-400 text-night-950 ring-leaf-400" : "text-night-300 ring-white/10 hover:text-white"}`}
          >
            {f.label}
          </button>
        ))}
        {!lobby && (
          <p className="ml-auto text-sm text-night-300">
            {view.phase === "podium" ? "Click New game on the live overview to pick the next quiz." : "A game is running: you can pick the next quiz when it's back in the lobby."}
          </p>
        )}
      </div>

      {status && (
        <p role="status" className="mt-4 text-sm text-night-200">
          {status}
        </p>
      )}

      <ul className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((quiz) => {
          const selected = quiz.id === view.quizId;
          const s = plays[quiz.id];
          return (
            <li
              key={quiz.id}
              className={`flex flex-col rounded-3xl p-5 ring-1 ${selected ? "bg-linear-to-br from-leaf-500 to-leaf-800 ring-leaf-400/60" : "bg-linear-to-br from-night-800 to-night-850 ring-white/5"}`}
            >
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full bg-night-950/30 px-2.5 py-1 text-xs font-bold tabular-nums">{formatNumber(quiz.count)} questions</span>
                <span className="rounded-full bg-night-950/30 px-2.5 py-1 text-xs font-bold tabular-nums">{quiz.seconds} s each</span>
                <span className={`ml-auto rounded-full px-2.5 py-1 text-xs font-bold ${quiz.builtIn ? "bg-night-950/30 text-night-200" : "bg-leaf-200 text-night-950"}`}>
                  {quiz.builtIn ? "Built-in" : "Yours"}
                </span>
              </div>
              <h2 className="mt-4 line-clamp-2 min-h-12 text-lg leading-snug font-extrabold" title={quiz.title}>
                {quiz.title}
              </h2>
              <p className={`mt-1 text-sm ${selected ? "text-leaf-200" : "text-night-300"}`}>
                {s ? `Played ${s.plays} ${s.plays === 1 ? "time" : "times"} · ${percent(s.accuracyN ? s.accuracySum / s.accuracyN : null)} accuracy · last ${dateTime(s.last)}` : "Not played yet"}
              </p>
              <div className="mt-5 flex items-center gap-1">
                {selected ? (
                  <span className="rounded-full bg-night-950 px-4 py-2 text-sm font-bold text-leaf-300">{lobby ? "Selected" : "Playing now"}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => act("select_quiz", { quizId: quiz.id })}
                    disabled={!lobby}
                    className="rounded-full bg-night-950 px-4 py-2 text-sm font-bold text-white hover:bg-night-900 disabled:opacity-40"
                  >
                    Play next
                  </button>
                )}
                <span className="ml-auto flex">
                  {!quiz.builtIn && (
                    <button type="button" className={`${LINK} ${selected ? "text-white/80" : ""}`} onClick={() => onEdit({ mode: "edit", id: quiz.id })}>
                      Edit
                    </button>
                  )}
                  <button type="button" className={`${LINK} ${selected ? "text-white/80" : ""}`} onClick={() => onEdit({ mode: "copy", id: quiz.id })}>
                    Duplicate
                  </button>
                  {!quiz.builtIn && (
                    <button type="button" className={`${LINK} ${selected ? "text-white/80" : ""} hover:text-rose-200`} onClick={() => remove(quiz)} disabled={busy}>
                      Delete
                    </button>
                  )}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && (
        <p className="mt-6 rounded-3xl bg-night-850 p-8 text-center text-night-300 ring-1 ring-white/5">
          No quizzes of your own yet. Click New quiz, or duplicate a built-in one.
        </p>
      )}
    </div>
  );
}

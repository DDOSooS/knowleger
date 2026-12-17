import { useEffect, useState } from "react";
import Avatar from "../../components/Avatar.jsx";
import { request } from "../../lib/api.js";
import { dateTime, duration, formatNumber, plural } from "../../lib/format.js";
import Link from "../Link.jsx";
import { navigate } from "../router.js";
import KpiBand from "../stats/KpiBand.jsx";
import { gameKpis } from "../stats/gameKpis.js";
import PlayerMatrix from "../stats/PlayerMatrix.jsx";
import QuestionStats from "../stats/QuestionStats.jsx";
import { reportCsv } from "../reportCsv.js";
import { CHIP, DANGER, MEDALS, SECONDARY } from "../buttons.js";

const TABS = [
  { id: "players", label: "Players" },
  { id: "questions", label: "Questions" },
];

function download(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// One finished game: KPIs, the top 3, each player's answers, and each question.
export default function ReportPage({ id, token }) {
  const [state, setState] = useState({ report: null, error: "" });
  const [tab, setTab] = useState("players");

  useEffect(() => {
    let cancelled = false;
    request(`host/report?id=${encodeURIComponent(id)}`, { token })
      .then(({ report }) => !cancelled && setState({ report, error: "" }))
      .catch((err) => !cancelled && setState({ report: null, error: err.message }));
    return () => {
      cancelled = true;
    };
  }, [id, token]);

  async function remove() {
    if (!window.confirm("Delete this report? This can't be undone.")) return;
    try {
      await request(`host/report?id=${encodeURIComponent(id)}`, { method: "DELETE", token });
      navigate("/host/reports");
    } catch (err) {
      setState((s) => ({ ...s, error: err.message }));
    }
  }

  const { report, error } = state;
  if (!report) {
    return (
      <div className="mx-auto max-w-7xl px-8 py-7">
        <Link to="/host/reports" className="inline-block text-sm font-bold text-night-300 hover:text-white">
          ← Reports
        </Link>
        <p className={`mt-6 ${error ? "text-rose-200" : "text-night-300"}`} role={error ? "alert" : undefined}>
          {error || "Loading…"}
        </p>
      </div>
    );
  }

  const minutes = Math.max(1, Math.round((report.endedAt - report.startedAt) / 60_000));
  const top = report.players.slice(0, 3);
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-8 py-7">
      <Link to="/host/reports" className="inline-block text-sm font-bold text-night-300 hover:text-white">
        ← Reports
      </Link>
      <header className="flex flex-wrap items-start gap-6">
        <div className="min-w-0 flex-1">
          <span className="inline-flex rounded-full bg-leaf-400/15 px-3 py-1 text-xs font-black text-leaf-300 ring-1 ring-leaf-400/30">Completed</span>
          <h1 className="mt-3 text-3xl font-black text-balance">{report.quizTitle}</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className={CHIP}>{dateTime(report.startedAt)}</span>
            <span className={CHIP}>{minutes} min</span>
            <span className={CHIP}>
              {report.questions.length} of {plural(report.total, "question")}
            </span>
            <span className={CHIP}>{report.seconds} s per question</span>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" className={SECONDARY} onClick={() => download(`${report.quizId}-${new Date(report.startedAt).toISOString().slice(0, 10)}.csv`, reportCsv(report))}>
            Download CSV
          </button>
          <button type="button" className={DANGER} onClick={remove}>
            Delete
          </button>
        </div>
      </header>
      {error && (
        <p role="alert" className="text-rose-200">
          {error}
        </p>
      )}

      <KpiBand items={gameKpis(report.questions, { players: report.players.length, total: report.total })} />

      {top.length > 0 && (
        <ol className="grid gap-4 sm:grid-cols-3" aria-label="Top 3">
          {top.map((p) => (
            <li key={p.pid} className={`flex items-center gap-3 rounded-3xl p-4 ring-1 ${p.rank === 1 ? "bg-linear-to-br from-leaf-500 to-leaf-800 ring-leaf-400/50" : "bg-night-850 ring-white/5"}`}>
              <span className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-black ${MEDALS[p.rank]}`}>{p.rank}</span>
              <Avatar name={p.name} className="size-11 rounded-full text-sm" />
              <div className="min-w-0">
                <p className="truncate font-extrabold">{p.name}</p>
                <p className={`text-sm tabular-nums ${p.rank === 1 ? "text-leaf-200" : "text-night-300"}`}>
                  {formatNumber(p.score)} pts · {duration(p.timeUsed)} total
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}

      <div>
        <div role="tablist" aria-label="Report views" className="flex gap-6 border-b border-white/5">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`report-tab-${t.id}`}
              aria-selected={t.id === tab}
              aria-controls={`report-panel-${t.id}`}
              onClick={() => setTab(t.id)}
              className={`-mb-px border-b-2 pb-3 text-sm font-bold ${t.id === tab ? "border-leaf-400 text-white" : "border-transparent text-night-300 hover:text-white"}`}
            >
              {t.label}
              <span className="ml-1.5 text-night-300 tabular-nums">{t.id === "players" ? report.players.length : report.questions.length}</span>
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`report-panel-${tab}`} aria-labelledby={`report-tab-${tab}`} className="pt-5">
          {tab === "players" ? <PlayerMatrix players={report.players} questions={report.questions} /> : <QuestionStats questions={report.questions} total={report.total} />}
        </div>
      </div>
    </div>
  );
}

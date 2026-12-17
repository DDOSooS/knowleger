import { useState } from "react";
import Countdown from "../../components/Countdown.jsx";
import Switch from "../../components/Switch.jsx";
import { formatNumber, plural, timeOfDay } from "../../lib/format.js";
import Link from "../Link.jsx";
import Stage from "../stage/Stage.jsx";
import WaitingRoom from "../WaitingRoom.jsx";
import KpiBand from "../stats/KpiBand.jsx";
import { gameKpis } from "../stats/gameKpis.js";
import PlayerMatrix from "../stats/PlayerMatrix.jsx";
import QuestionStats from "../stats/QuestionStats.jsx";
import { isLive, phaseLabel, primaryAction } from "../phase.js";
import { CHIP, DANGER, PANEL, PRIMARY, SECONDARY } from "../buttons.js";

function StatusBadge({ view }) {
  if (isLive(view)) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-1 text-xs font-black text-rose-200 ring-1 ring-rose-400/30">
        <span className="size-2 animate-pulse rounded-full bg-rose-400 motion-reduce:animate-none" aria-hidden="true" />
        Live
      </span>
    );
  }
  if (view.phase === "podium") {
    return <span className="inline-flex items-center gap-1.5 rounded-full bg-leaf-400/15 px-3 py-1 text-xs font-black text-leaf-300 ring-1 ring-leaf-400/30">Completed</span>;
  }
  return <span className="inline-flex items-center gap-1.5 rounded-full bg-night-700 px-3 py-1 text-xs font-black text-night-200">Lobby</span>;
}

// What is happening right now: the question progress and, during a question, the
// answers coming in.
function NowStrip({ view }) {
  const progress = view.total ? Math.min(1, view.q / view.total) : 0;
  const answered = view.playerCount ? view.answeredCount / view.playerCount : 0;
  return (
    <div className={`${PANEL} grid gap-5 p-5 md:grid-cols-2`}>
      <div>
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-bold">{phaseLabel(view)}</span>
          <span className="text-night-300 tabular-nums">
            {view.q} of {plural(view.total, "question")}
          </span>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-night-700">
          <div className="h-full rounded-full bg-leaf-400 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
      {view.phase === "question" && (
        <div>
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-bold tabular-nums">
              {formatNumber(view.answeredCount)} of {formatNumber(view.playerCount)} answered
            </span>
            <span className="text-night-300">
              <Countdown deadline={view.deadline} variant="big" className="text-sm" suffix=" s" /> left
            </span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-night-700">
            <div className="h-full rounded-full bg-amber-300 transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${answered * 100}%` }} />
          </div>
        </div>
      )}
      {view.phase === "question" && view.playerCount > 0 && view.answeredCount >= view.playerCount && (
        <p className="text-sm text-leaf-300 md:col-span-2">Everyone has answered. They can still change their answer until the time is up, or press End timer to show the answer now.</p>
      )}
      {view.phase !== "question" && (
        <p className="self-center text-sm text-night-300">
          {view.phase === "reveal" && view.reveal
            ? `${formatNumber(view.reveal.counts.reduce((a, b) => a + b, 0))} answers to question ${view.q}.`
            : view.phase === "top3"
              ? view.autoNext
                ? "The next question starts automatically."
                : "Press Next question (or the right arrow) when you're ready."
              : "The first question starts in a few seconds."}
        </p>
      )}
    </div>
  );
}

const TABS = [
  { id: "stage", label: "Stage" },
  { id: "players", label: "Players" },
  { id: "questions", label: "Questions" },
];

// The live overview: the game right now, its KPIs, the players, and each question.
export default function LivePage({ view, stats, act, busy, onPresent }) {
  const [tab, setTab] = useState("stage");
  const lobby = view.phase === "lobby";
  const primary = primaryAction(view);
  const quiz = view.quizzes.find((q) => q.id === view.quizId);
  const questions = !lobby && stats?.questions ? stats.questions : [];
  const pending = view.players.pending.length;

  function newGame() {
    if (!lobby && view.phase !== "podium" && !window.confirm("Start a new game? Scores go back to 0.")) return;
    act("new_game");
  }
  function remove(player) {
    if (window.confirm(`Remove ${player.name}?`)) act("kick", { pid: player.pid });
  }
  function removeAll() {
    if (window.confirm("Remove every player and go back to the lobby? They will need to join again.")) act("clear_players");
  }
  const everyone = view.players.accepted.length + pending + view.players.rejected.length;

  const counts = { players: view.players.accepted.length, questions: questions.length };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-8 py-7">
      <header className="flex flex-wrap items-start gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge view={view} />
            <span className="text-sm font-semibold text-night-300">{phaseLabel(view)}</span>
          </div>
          <h1 className="mt-3 text-3xl font-black text-balance">{view.quizTitle}</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            {quiz && <span className={CHIP}>{quiz.builtIn ? "Built-in" : "Your quiz"}</span>}
            <span className={CHIP}>{plural(view.total, "question")}</span>
            <span className={CHIP}>{view.seconds} s per question</span>
            {!lobby && stats?.startedAt && <span className={CHIP}>Started {timeOfDay(stats.startedAt)}</span>}
            {lobby && (
              <Link to="/host/quizzes" className={`${CHIP} hover:text-white`}>
                Change quiz
              </Link>
            )}
          </div>
        </div>
        <div className="flex flex-col items-end gap-3">
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={SECONDARY} onClick={onPresent} title="P">
              Present
            </button>
            {isLive(view) && (
              <button type="button" className={SECONDARY} onClick={newGame} disabled={busy}>
                New game
              </button>
            )}
            {view.phase === "podium" ? (
              <button type="button" className={PRIMARY} onClick={newGame} disabled={busy} title="Back to the lobby with the same players">
                New game
              </button>
            ) : (
              primary && (
                <button type="button" className={`${PRIMARY} min-w-36`} onClick={() => act(primary.action)} disabled={busy || primary.disabled} title="Right arrow or space">
                  {primary.label}
                </button>
              )
            )}
          </div>
          <div className="flex gap-1">
            <Switch label="Auto-accept" checked={view.autoAccept} onChange={(value) => act("auto_accept", { value })} />
            <Switch label="Auto-advance" checked={view.autoNext} onChange={(value) => act("auto_next", { value })} />
          </div>
        </div>
      </header>

      {pending > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-amber-300/10 px-4 py-3 text-sm ring-1 ring-amber-300/30" role="status">
          <span className="grid size-6 place-items-center rounded-full bg-amber-300 text-xs font-black text-night-950 tabular-nums">{pending}</span>
          <span className="font-semibold text-amber-100">
            {pending === 1 ? "1 player is" : `${pending} players are`} waiting to join.
          </span>
          <button type="button" className="ml-auto rounded-full bg-amber-300 px-4 py-1.5 text-xs font-black text-night-950 hover:bg-amber-200" onClick={() => act("accept_all")}>
            Accept all
          </button>
          <button type="button" className="rounded-full px-3 py-1.5 text-xs font-bold text-amber-100 underline-offset-2 hover:underline" onClick={() => setTab("players")}>
            Review
          </button>
        </div>
      )}

      {isLive(view) && <NowStrip view={view} />}

      {lobby ? (
        <div className={`${PANEL} grid gap-4 p-5 sm:grid-cols-3`}>
          {[
            ["1", "Players scan the QR code", "Show the stage with Present, or share the address."],
            ["2", "Accept them", "Here, in the Players tab, or turn on Auto-accept."],
            ["3", "Start the quiz", "With the button above, or the right arrow."],
          ].map(([n, title, text]) => (
            <div key={n} className="flex gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-leaf-400 text-sm font-black text-night-950">{n}</span>
              <div>
                <p className="font-bold">{title}</p>
                <p className="mt-0.5 text-sm text-night-300">{text}</p>
              </div>
            </div>
          ))}
          {view.reportId && (
            <p className="text-sm text-night-300 sm:col-span-3">
              The last game's results are saved.{" "}
              <Link to={`/host/reports/${view.reportId}`} className="font-bold text-leaf-300 hover:underline">
                Open the report
              </Link>
            </p>
          )}
        </div>
      ) : (
        <KpiBand items={gameKpis(questions, { players: counts.players, waiting: pending, total: view.total })} />
      )}

      {view.phase === "podium" && view.reportId && (
        <p className="text-sm text-night-300">
          This game is saved in Reports.{" "}
          <Link to={`/host/reports/${view.reportId}`} className="font-bold text-leaf-300 hover:underline">
            Open the full report
          </Link>
        </p>
      )}

      <div>
        <div role="tablist" aria-label="Live views" className="flex gap-6 border-b border-white/5">
          {TABS.map((t) => {
            const selected = t.id === tab;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`live-tab-${t.id}`}
                aria-selected={selected}
                aria-controls={`live-panel-${t.id}`}
                onClick={() => setTab(t.id)}
                className={`-mb-px border-b-2 pb-3 text-sm font-bold transition motion-reduce:transition-none ${selected ? "border-leaf-400 text-white" : "border-transparent text-night-300 hover:text-white"}`}
              >
                {t.label}
                {t.id !== "stage" && <span className="ml-1.5 text-night-300 tabular-nums">{counts[t.id]}</span>}
                {t.id === "players" && pending > 0 && <span className="ml-1.5 rounded-full bg-amber-300 px-1.5 text-xs text-night-950 tabular-nums">{pending}</span>}
              </button>
            );
          })}
        </div>
        <div role="tabpanel" id={`live-panel-${tab}`} aria-labelledby={`live-tab-${tab}`} className="pt-5">
          {tab === "stage" && (
            <div>
              <Stage view={view} className="aspect-video w-full rounded-3xl shadow-2xl ring-1 ring-white/5" />
              <p className="mt-3 text-sm text-night-300">This is what the projector shows. Press Present (P) to show it full screen.</p>
            </div>
          )}
          {tab === "players" && (
            <div className="space-y-5">
              {(pending > 0 || view.players.rejected.length > 0) && <WaitingRoom view={view} act={act} />}
              <PlayerMatrix
                players={view.players.accepted}
                questions={questions}
                onRemove={remove}
                empty={lobby ? "Accepted players appear here. Players join by scanning the QR code on the stage." : "No players in this game."}
              />
              {everyone > 0 && (
                <div className="flex justify-end">
                  <button type="button" className={DANGER} onClick={removeAll} disabled={busy}>
                    Remove all players
                  </button>
                </div>
              )}
            </div>
          )}
          {tab === "questions" && <QuestionStats questions={questions} total={view.total} newestFirst empty={lobby ? "Start the quiz to see each question's answers here." : undefined} />}
        </div>
      </div>
    </div>
  );
}

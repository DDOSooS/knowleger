import CodeBlock from "../../components/CodeBlock.jsx";
import { LETTERS, duration, formatNumber, percent } from "../../lib/format.js";
import { questionAccuracy } from "../../../shared/kpis.js";
import Ring from "./Ring.jsx";

function Legend({ color, label, value }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-night-300">{label}</dt>
      <dd className="mt-1 flex items-center gap-2 text-lg font-black tabular-nums">
        <span className={`size-3 rounded-sm ${color}`} aria-hidden="true" />
        {formatNumber(value)}
      </dd>
    </div>
  );
}

function QuestionCard({ record, total }) {
  const answered = record.correct + record.incorrect;
  const accuracy = questionAccuracy(record);
  return (
    <article className="rounded-3xl bg-night-850 p-5 ring-1 ring-white/5" aria-label={`Question ${record.q}`}>
      <header className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded-full bg-leaf-400 px-3 py-1 text-xs font-black text-night-950">
          Question {record.q} of {total}
        </span>
        {record.section && <span className="rounded-full bg-night-800 px-3 py-1 text-xs font-semibold text-night-200">{record.section}</span>}
        <span className="ml-auto text-xs font-semibold text-night-300">
          Avg. time {duration(record.avgMs)} · {formatNumber(answered)} answers
        </span>
      </header>
      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_14rem]">
        <div className="min-w-0">
          <h3 className="text-base leading-snug font-bold">{record.text}</h3>
          <CodeBlock code={record.code} className="mt-3 max-h-48 overflow-y-auto p-3 text-sm" />
          <ul className="mt-4 space-y-3">
            {record.options.map((option, i) => {
              const count = record.counts[i];
              const share = answered ? count / answered : 0;
              const correct = i === record.correctIndex;
              return (
                <li key={i}>
                  <div className="flex items-baseline gap-2 text-sm">
                    <span className={`font-black ${correct ? "text-leaf-300" : "text-night-300"}`}>{LETTERS[i]}</span>
                    <span className={`min-w-0 flex-1 break-words ${record.code ? "font-mono" : ""} ${correct ? "font-semibold text-white" : "text-night-200"}`}>{option}</span>
                    {correct && <span className="rounded-full bg-leaf-400/15 px-2 text-xs font-bold text-leaf-300">Correct answer</span>}
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-night-700" aria-hidden="true">
                    <div
                      className={`h-full rounded-full transition-[width] duration-700 motion-reduce:transition-none ${correct ? "bg-leaf-400" : "bg-rose-400"}`}
                      style={{ width: `${share * 100}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-night-300 tabular-nums">
                    {formatNumber(count)} {count === 1 ? "answer" : "answers"} · <span className="font-bold text-night-200">{percent(answered ? share : null)}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
        <section className="self-start rounded-2xl bg-night-900 p-4 ring-1 ring-white/5" aria-label="Statistics">
          <h4 className="border-b border-white/5 pb-3 font-extrabold">Statistics</h4>
          <dl className="mt-3 space-y-3">
            <Legend color="bg-leaf-400" label="Correct" value={record.correct} />
            <Legend color="bg-rose-400" label="Incorrect" value={record.incorrect} />
            <Legend color="bg-night-600" label="No answer" value={record.noAnswer} />
            <div>
              <dt className="text-xs font-semibold text-night-300">Accuracy</dt>
              <dd className="mt-1 flex items-center gap-2 text-lg font-black tabular-nums">
                <Ring value={accuracy} className="size-6" width={9} />
                {percent(accuracy)}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </article>
  );
}

// Answer breakdown per question, with the hardest and easiest questions called out.
export default function QuestionStats({ questions, total, newestFirst = false, empty = "Questions appear here after their reveal." }) {
  if (questions.length === 0) {
    return <p className="rounded-2xl bg-night-850 p-6 text-center text-night-300 ring-1 ring-white/5">{empty}</p>;
  }
  const scored = questions.filter((q) => questionAccuracy(q) !== null);
  const byAccuracy = [...scored].sort((a, b) => questionAccuracy(a) - questionAccuracy(b));
  const hardest = byAccuracy[0];
  const easiest = byAccuracy.at(-1);
  const list = newestFirst ? [...questions].reverse() : questions;
  return (
    <div className="space-y-4">
      {scored.length >= 2 && hardest !== easiest && (
        <div className="grid gap-3 sm:grid-cols-2">
          <p className="rounded-2xl bg-rose-500/10 px-4 py-3 text-sm ring-1 ring-rose-400/20">
            <span className="font-bold text-rose-200">Hardest: question {hardest.q}</span>
            <span className="text-night-200"> · {percent(questionAccuracy(hardest))} correct. Worth going over in class.</span>
          </p>
          <p className="rounded-2xl bg-leaf-400/10 px-4 py-3 text-sm ring-1 ring-leaf-400/20">
            <span className="font-bold text-leaf-300">Easiest: question {easiest.q}</span>
            <span className="text-night-200"> · {percent(questionAccuracy(easiest))} correct.</span>
          </p>
        </div>
      )}
      {list.map((record) => (
        <QuestionCard key={record.q} record={record} total={total} />
      ))}
    </div>
  );
}

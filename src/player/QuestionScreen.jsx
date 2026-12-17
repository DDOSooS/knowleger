import { useState } from "react";
import { request, useServerClock } from "../lib/api.js";
import CodeBlock from "../components/CodeBlock.jsx";
import Countdown from "../components/Countdown.jsx";
import OptionButton from "../components/OptionButton.jsx";
import TimeBar from "../components/TimeBar.jsx";

// P6. Keyed by the question's start time, so local state resets for each question.
export default function QuestionScreen({ state, pid, onAnswered }) {
  const { q, question, deadline, seconds, me } = state;
  const [picked, setPicked] = useState(null);
  const [error, setError] = useState("");
  const now = useServerClock(true, 250);
  const timeUp = now >= deadline;
  // After a refresh, the server remembers the answer.
  const chosen = me.answeredThisQuestion ? me.choice : picked;
  const locked = chosen !== null;

  async function choose(choice) {
    if (locked || timeUp) return;
    setPicked(choice);
    setError("");
    try {
      await request("answer", { method: "POST", body: { pid, q, choice } });
      onAnswered();
    } catch (err) {
      if (err.code === "network" || err.status >= 500) {
        setPicked(null);
        setError("Couldn't send your answer. Tap again.");
      } else {
        setError(err.message);
      }
    }
  }

  const message = error || (locked ? "Answer locked" : timeUp ? "Time's up" : "");
  return (
    <div className="flex flex-1 flex-col gap-4 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate rounded-full bg-night-800 px-3 py-1 text-sm font-semibold text-night-200 ring-1 ring-white/5">
          {question.section || "Question"}
        </span>
        <Countdown deadline={deadline} variant="pill" />
      </div>
      <TimeBar deadline={deadline} seconds={seconds} className="h-2 bg-night-800" />
      <h1 className="text-xl leading-snug font-bold">{question.text}</h1>
      <CodeBlock code={question.code} className="p-3 text-sm" />
      <div className="mt-auto grid gap-3">
        {question.options.map((option, i) => (
          <OptionButton
            key={i}
            index={i}
            text={option}
            mono={Boolean(question.code)}
            state={chosen === null ? "idle" : chosen === i ? "chosen" : "faded"}
            disabled={locked || timeUp}
            onClick={() => choose(i)}
          />
        ))}
      </div>
      <p aria-live="polite" className={`min-h-7 text-center text-lg font-bold ${error ? "text-rose-300" : "text-leaf-300"}`}>
        {message}
      </p>
    </div>
  );
}

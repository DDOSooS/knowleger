import { useRef, useState } from "react";
import { request, useServerClock } from "../lib/api.js";
import CodeBlock from "../components/CodeBlock.jsx";
import Countdown from "../components/Countdown.jsx";
import OptionButton from "../components/OptionButton.jsx";
import TimeBar from "../components/TimeBar.jsx";

// P6. Keyed by the question's start time, so local state resets for each question.
// Players can change their answer until the time is up; they only learn whether it
// was right at the reveal.
export default function QuestionScreen({ state, pid, onAnswered }) {
  const { q, question, deadline, seconds, me } = state;
  const [picked, setPicked] = useState(null); // the latest tap, shown before the server confirms it
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Answers are sent one at a time, so the server always ends up with the latest tap.
  const outbox = useRef({ busy: false, next: null, saved: null });
  const now = useServerClock(true, 250);
  const timeUp = now >= deadline;
  // After a refresh, the server remembers the answer.
  const chosen = picked ?? (me.answeredThisQuestion ? me.choice : null);

  async function flush() {
    const box = outbox.current;
    if (box.busy) return;
    box.busy = true;
    setSaving(true);
    while (box.next !== null) {
      const choice = box.next;
      box.next = null;
      try {
        await request("answer", { method: "POST", body: { pid, q, choice } });
        box.saved = choice;
        setError("");
      } catch (err) {
        if (box.next !== null) continue; // a newer tap replaces this one
        setPicked(box.saved);
        setError(err.code === "network" || err.status >= 500 ? "Couldn't save your answer. Tap again." : err.message);
      }
    }
    box.busy = false;
    setSaving(false);
    onAnswered();
  }

  function choose(choice) {
    if (timeUp || choice === chosen) return;
    setPicked(choice);
    setError("");
    outbox.current.next = choice;
    flush();
  }

  let message = "";
  if (error) message = error;
  else if (timeUp) message = chosen !== null ? "Time's up. Wait for the answer…" : "Time's up";
  else if (saving) message = "Saving…";
  else if (chosen !== null) message = "Answer saved. Tap another one to change it.";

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
            state={chosen === i ? "chosen" : timeUp ? "faded" : chosen !== null ? "other" : "idle"}
            disabled={timeUp}
            onClick={() => choose(i)}
          />
        ))}
      </div>
      <p aria-live="polite" className={`min-h-7 text-center text-base font-bold ${error ? "text-rose-300" : "text-leaf-300"}`}>
        {message}
      </p>
    </div>
  );
}

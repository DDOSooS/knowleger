import { useState } from "react";
import { LETTERS, formatNumber, ordinal } from "../lib/format.js";

const REACTIONS = {
  correct: {
    bg: "bg-linear-to-b from-leaf-600 to-leaf-800",
    emoji: "🔥",
    motion: "animate-pop",
    title: (last) => `Correct! +${formatNumber(last.points)}`,
    captions: () => ["Python wizard.", "Clean. Very clean.", "Easy money.", "Nailed it."],
  },
  wrong: {
    bg: "bg-rose-800",
    emoji: "🤦",
    motion: "animate-bruh",
    title: () => "Bruh.",
    captions: () => ["Bruh… really?", "Bruh moment.", "That was not it, chief.", "Python is disappointed."],
  },
  none: {
    bg: "bg-night-700",
    emoji: "😴",
    motion: "animate-snooze",
    title: () => "Too slow, bruh",
    captions: (seconds) => ["The clock beat you this time.", `${seconds} seconds… and nothing?`, "Wake up, the next one is coming."],
  },
};

// P7. Keyed by question number, so the random caption stays put during the reveal.
export default function ReactionScreen({ state }) {
  const { me, q, reveal, question, seconds } = state;
  const [seed] = useState(() => Math.random());
  const last = me.last?.q === q ? me.last : null;
  const kind = !last || last.choice === null ? "none" : last.correct ? "correct" : "wrong";
  const r = REACTIONS[kind];
  const captions = r.captions(seconds);
  const correct = reveal.correctIndex;

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 pb-10 text-center">
      <div className={`fixed inset-0 -z-10 ${r.bg}`} aria-hidden="true" />
      <span className={`text-8xl leading-none ${r.motion} motion-reduce:animate-none`} aria-hidden="true">
        {r.emoji}
      </span>
      <h1 className="text-4xl font-black">{r.title(last)}</h1>
      <p className="text-xl font-semibold text-white/85">{captions[Math.floor(seed * captions.length)]}</p>
      <p className="mt-4 rounded-3xl bg-black/25 px-5 py-3 text-base font-semibold">
        Correct answer: {LETTERS[correct]}. {question.options[correct]}
        {me.rank ? ` · You are ${ordinal(me.rank)}.` : ""}
      </p>
    </div>
  );
}

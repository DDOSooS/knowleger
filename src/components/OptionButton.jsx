import { LETTERS } from "../lib/format.js";
import { OPTION_STYLES } from "./optionStyles.js";

// A big answer button on the phone. `state`: "idle", "chosen", "other" (another answer
// is chosen; this one can still be picked instead) or "faded" (time is up).
export default function OptionButton({ index, text, mono = false, state = "idle", disabled = false, onClick }) {
  const look =
    state === "chosen"
      ? "ring-4 ring-white ring-offset-2 ring-offset-night-950 scale-[1.02]"
      : state === "faded"
        ? "opacity-35"
        : state === "other"
          ? "opacity-60 active:scale-[0.97]"
          : "active:scale-[0.97]";
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={state === "chosen"}
      className={`flex min-h-16 w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-xl font-bold shadow-lg transition motion-reduce:transition-none disabled:cursor-default ${OPTION_STYLES[index]} ${look}`}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-black/30 text-xl font-black text-white">
        {LETTERS[index]}
      </span>
      {/* 20 px bold counts as large text, so white on rose and emerald meets WCAG AA (3:1). */}
      <span className={`min-w-0 break-words ${mono ? "font-mono" : ""}`}>{text}</span>
    </button>
  );
}

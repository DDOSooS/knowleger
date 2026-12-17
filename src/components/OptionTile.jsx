import { LETTERS, formatNumber } from "../lib/format.js";
import { OPTION_STYLES } from "./optionStyles.js";

// An answer on the projector. With `reveal`, wrong answers fade, the correct one gets
// a white ring, and each answer shows its count and a bar for its share.
export default function OptionTile({ index, text, mono = false, reveal = null }) {
  const correct = reveal?.correct;
  const look = reveal ? (correct ? "ring-[0.4cqw] ring-white scale-[1.02]" : "opacity-35") : "";
  return (
    <div
      className={`relative flex min-h-[7cqw] items-center gap-[1.2cqw] overflow-hidden rounded-[1.6cqw] px-[1.4cqw] py-[1cqw] shadow-xl transition duration-500 motion-reduce:transition-none ${OPTION_STYLES[index]} ${look}`}
    >
      {reveal && (
        <div
          className="absolute inset-y-0 left-0 bg-black/20 transition-[width] duration-700 motion-reduce:transition-none"
          style={{ width: `${reveal.share * 100}%` }}
          aria-hidden="true"
        />
      )}
      <span className="relative grid size-[4.2cqw] shrink-0 place-items-center rounded-[1cqw] bg-black/30 text-[2.4cqw] font-black text-white">
        {LETTERS[index]}
      </span>
      <span className={`relative min-w-0 flex-1 text-[2cqw] leading-tight font-bold break-words ${mono ? "font-mono" : ""}`}>
        {text}
      </span>
      {reveal && (
        <span className="relative text-[2.4cqw] font-black tabular-nums" aria-label={`${reveal.count} answers`}>
          {formatNumber(reveal.count)}
        </span>
      )}
    </div>
  );
}

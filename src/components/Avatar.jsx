import { initials } from "../lib/format.js";

// Light gradients, so the dark initials always have enough contrast.
const GRADIENTS = [
  "from-rose-300 to-orange-300",
  "from-sky-300 to-indigo-400",
  "from-emerald-300 to-teal-400",
  "from-amber-200 to-orange-400",
  "from-fuchsia-300 to-violet-400",
  "from-cyan-200 to-blue-400",
  "from-lime-200 to-emerald-400",
  "from-violet-300 to-indigo-400",
];

function hash(text) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)) | 0;
  return Math.abs(h);
}

// A square tile with the player's initials; the same name always gets the same colors.
export default function Avatar({ name, className = "" }) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center bg-linear-to-br font-black text-slate-950 ${GRADIENTS[hash(name) % GRADIENTS.length]} ${className}`}
    >
      {initials(name)}
    </span>
  );
}

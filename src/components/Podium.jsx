import Avatar from "./Avatar.jsx";
import { formatNumber, ordinal } from "../lib/format.js";

// Three blocks, 2nd · 1st · 3rd, sized with container units (cqw). They rise in order
// 3rd → 2nd → 1st; then each avatar and name fades in. 1st is the green block with
// the crown. FIRST_SHOWN_MS tells the parent when to start the confetti.
const RISE_MS = 1200;
const PLACES = {
  1: { delay: 2 * RISE_MS, height: "h-[15.5cqw]", block: "from-leaf-500 to-leaf-700", ring: "ring-leaf-400" },
  2: { delay: 1 * RISE_MS, height: "h-[12cqw]", block: "from-night-600 to-night-800", ring: "ring-slate-200" },
  3: { delay: 0, height: "h-[10cqw]", block: "from-night-600 to-night-800", ring: "ring-orange-300" },
};
export const FIRST_SHOWN_MS = 2 * RISE_MS + 900;

export default function Podium({ top3 }) {
  const byRank = Object.fromEntries(top3.map((row) => [row.rank, row]));
  return (
    <div className="relative isolate flex items-end justify-center gap-[0.6cqw]">
      <div
        className="pointer-events-none absolute -top-[6cqw] left-1/2 -z-10 h-[34cqw] w-[40cqw] -translate-x-1/2 bg-[radial-gradient(ellipse_at_center,rgba(82,221,140,0.22),transparent_65%)]"
        aria-hidden="true"
      />
      {[2, 1, 3].map((rank) => (byRank[rank] ? <Place key={rank} row={byRank[rank]} /> : <div key={rank} className="w-[19cqw]" />))}
    </div>
  );
}

function Place({ row }) {
  const place = PLACES[row.rank];
  const fade = { animationDelay: `${place.delay + 700}ms` };
  return (
    <div className="flex w-[19cqw] flex-col items-center">
      {row.rank === 1 && (
        <span className="animate-pop text-[3.2cqw] leading-none motion-reduce:animate-none" style={fade} aria-label="Winner">
          👑
        </span>
      )}
      <div className="flex w-full animate-fade-up flex-col items-center motion-reduce:animate-none" style={fade}>
        <Avatar name={row.name} className={`size-[6.4cqw] rounded-full text-[2.2cqw] ring-[0.35cqw] ring-offset-[0.3cqw] ring-offset-night-950 ${place.ring}`} />
        <div className="mt-[0.6cqw] max-w-full truncate text-[2cqw] font-extrabold">{row.name}</div>
        <div className="mb-[0.9cqw] text-[1.6cqw] font-bold text-leaf-300 tabular-nums">{formatNumber(row.score)} pts</div>
      </div>
      <div
        className={`flex w-full origin-bottom animate-rise flex-col items-center rounded-t-[1.2cqw] bg-linear-to-b pt-[1cqw] motion-reduce:animate-none ${place.height} ${place.block}`}
        style={{ animationDelay: `${place.delay}ms` }}
      >
        <span className="text-[5cqw] leading-none font-black text-white/90">{row.rank}</span>
        <span className="mt-[0.3cqw] text-[1.1cqw] font-bold text-white/70">{ordinal(row.rank)} place</span>
      </div>
    </div>
  );
}

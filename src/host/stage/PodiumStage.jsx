import Avatar from "../../components/Avatar.jsx";
import Confetti from "../../components/Confetti.jsx";
import Podium, { FIRST_SHOWN_MS } from "../../components/Podium.jsx";
import { formatNumber } from "../../lib/format.js";
import { byRank } from "../ranking.js";

const MORE = 7; // places 4 to 10 under the podium

// H8: the podium, then places 4 to 10.
export default function PodiumStage({ view }) {
  const rest = byRank(view.players.accepted).filter((p) => p.rank > 3).slice(0, MORE);
  const later = { animationDelay: `${FIRST_SHOWN_MS}ms` };
  return (
    <div className="flex flex-1 flex-col items-center gap-[1.4cqw]">
      <div className="text-center">
        <p className="text-[1.4cqw] font-bold text-night-300">{view.quizTitle}</p>
        <h1 className="mt-[0.3cqw] text-[3.4cqw] leading-none font-black">Final results</h1>
      </div>
      <div className="w-full">
        <Podium top3={view.top3} />
      </div>
      <p
        className="animate-fade-up rounded-full bg-night-850 px-[1.6cqw] py-[0.6cqw] text-[1.4cqw] font-semibold text-night-300 ring-1 ring-white/5 motion-reduce:animate-none"
        style={later}
      >
        <span className="text-white tabular-nums">{formatNumber(view.playerCount)}</span> {view.playerCount === 1 ? "player" : "players"} ·{" "}
        <span className="text-white tabular-nums">{view.total}</span> {view.total === 1 ? "question" : "questions"}
      </p>
      {rest.length > 0 && (
        <ol className="w-full max-w-[64cqw] animate-fade-up space-y-[0.6cqw] motion-reduce:animate-none" style={later} aria-label="Places 4 to 10">
          {rest.map((p) => (
            <li
              key={p.pid}
              className="grid grid-cols-[6cqw_minmax(0,1fr)_auto] items-center rounded-[1.2cqw] bg-night-850 px-[1.4cqw] py-[0.7cqw] text-[1.6cqw] ring-1 ring-white/5"
            >
              <span className="font-black text-night-300 tabular-nums">{p.rank}</span>
              <span className="flex min-w-0 items-center gap-[1cqw]">
                <Avatar name={p.name} className="size-[2.4cqw] rounded-full text-[0.9cqw]" />
                <span className="truncate font-bold">{p.name}</span>
              </span>
              <span className="font-black tabular-nums">{formatNumber(p.score)}</span>
            </li>
          ))}
        </ol>
      )}
      {view.top3.length > 0 && <Confetti delayMs={FIRST_SHOWN_MS} durationMs={9000} contained />}
    </div>
  );
}

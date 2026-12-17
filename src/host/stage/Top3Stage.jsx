import Countdown from "../../components/Countdown.jsx";
import Leaderboard from "../../components/Leaderboard.jsx";

// H7
export default function Top3Stage({ view }) {
  return (
    <div className="mx-auto flex w-full max-w-[78cqw] flex-1 flex-col justify-center gap-[2cqw]">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-[1.4cqw] font-bold text-night-300">
            After question {view.q} of {view.total}
          </p>
          <h1 className="mt-[0.3cqw] text-[4.4cqw] leading-none font-black">Top 3</h1>
        </div>
        <p className="rounded-full bg-night-850 px-[1.6cqw] py-[0.7cqw] text-[1.5cqw] font-semibold text-night-300 ring-1 ring-white/5">
          Next: <span className="text-white">question {view.q + 1}</span>
          {view.autoNext && view.phaseEndsAt && (
            <>
              {" "}
              in <Countdown deadline={view.phaseEndsAt} variant="big" className="text-[1.5cqw]" suffix=" s" />
            </>
          )}
        </p>
      </div>
      {view.top3.length > 0 ? <Leaderboard rows={view.top3} variant="stage" /> : <p className="text-[2cqw] text-night-300">No scores yet.</p>}
    </div>
  );
}

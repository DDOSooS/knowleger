import { plural } from "../../lib/format.js";
import CountdownRing from "../../components/CountdownRing.jsx";

// H4: "Get ready!" and a 5…1 countdown ring.
export default function GetReadyStage({ view }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-[2.4cqw]">
      <p className="text-[1.5cqw] font-bold text-night-300">
        {view.quizTitle} · {plural(view.total, "question")} · {view.seconds} s each
      </p>
      <h1 className="text-[5cqw] leading-none font-black">Get ready!</h1>
      <CountdownRing endsAt={view.phaseEndsAt} totalMs={5000} className="size-[24cqw]" textClass="text-[11cqw]" />
    </div>
  );
}

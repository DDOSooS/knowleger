import CodeBlock from "../../components/CodeBlock.jsx";
import Countdown from "../../components/Countdown.jsx";
import OptionTile from "../../components/OptionTile.jsx";
import TimeBar from "../../components/TimeBar.jsx";
import { formatNumber } from "../../lib/format.js";

const CHIP = "rounded-full bg-night-850 px-[1.2cqw] py-[0.5cqw] text-[1.3cqw] font-bold ring-1 ring-white/5";

// H5 (question) and H6 (reveal).
export default function QuestionStage({ view }) {
  const { question, reveal } = view;
  const total = reveal ? reveal.counts.reduce((sum, n) => sum + n, 0) : 0;
  return (
    <div className="flex flex-1 flex-col gap-[1.4cqw]">
      <div className="flex items-center gap-[1cqw]">
        <span className={`${CHIP} bg-leaf-400! text-night-950`}>
          Question {view.q} of {view.total}
        </span>
        {question.section && <span className={`${CHIP} text-night-200`}>{question.section}</span>}
        <span className={`${CHIP} text-night-300 tabular-nums`}>
          <span className="text-white">{formatNumber(view.answeredCount)}</span> / {formatNumber(view.playerCount)} answered
        </span>
        <div className="ml-auto flex items-center gap-[1cqw] rounded-full bg-night-850 py-[0.4cqw] pr-[1.4cqw] pl-[1.2cqw] ring-1 ring-white/5">
          <span className="text-[1.2cqw] font-bold text-night-300">{reveal ? "Time's up" : "Time left"}</span>
          {reveal ? (
            <span className="text-[3.4cqw] leading-none font-black text-white/40 tabular-nums">0</span>
          ) : (
            <Countdown deadline={view.deadline} variant="big" className="text-[3.4cqw] leading-none" />
          )}
        </div>
      </div>
      {!reveal && <TimeBar deadline={view.deadline} seconds={view.seconds} className="h-[0.6cqw] bg-night-800" />}
      <h1 className="text-[2.8cqw] leading-tight font-extrabold">{question.text}</h1>
      <CodeBlock code={question.code} className="max-h-[32cqh] overflow-y-auto bg-night-900! p-[1.4cqw] text-[1.6cqw]" />
      <div className="mt-auto grid grid-cols-2 gap-[1.2cqw]">
        {question.options.map((option, i) => (
          <OptionTile
            key={i}
            index={i}
            text={option}
            mono={Boolean(question.code)}
            reveal={
              reveal && {
                correct: i === reveal.correctIndex,
                count: reveal.counts[i],
                share: total ? reveal.counts[i] / total : 0,
              }
            }
          />
        ))}
      </div>
    </div>
  );
}

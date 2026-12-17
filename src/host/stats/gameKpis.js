import { duration, formatNumber, percent, plural } from "../../lib/format.js";
import { quizKpis } from "../../../shared/kpis.js";

// The quiz KPIs from the question records, plus the player count.
export function gameKpis(questions, { players, waiting = 0, total }) {
  const k = quizKpis(questions);
  const expected = k.answers + k.noAnswer;
  return [
    { label: "Accuracy", ring: k.accuracy, value: percent(k.accuracy), hint: "Correct answers of all expected" },
    { label: "Participation", ring: k.participation, value: percent(k.participation), hint: "Questions answered, not skipped" },
    {
      label: "Answers",
      value: formatNumber(k.answers),
      hint: expected ? `of ${formatNumber(expected)} expected · ${k.questions} of ${plural(total, "question")}` : `${k.questions} of ${plural(total, "question")}`,
    },
    { label: "Avg answer time", value: duration(k.avgMs), hint: "Time to pick an answer" },
    { label: "Players", value: formatNumber(players), hint: waiting > 0 ? `${waiting} waiting to join` : "Accepted players" },
  ];
}

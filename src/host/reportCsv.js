import { LETTERS } from "../lib/format.js";
import { playerKpis } from "../../shared/kpis.js";

// A spreadsheet-safe cell: quoted, and text that starts like a formula is prefixed.
function cell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

// One row per player: place, points, KPIs, then the answer to each question.
export function reportCsv(report) {
  const head = ["Place", "Name", "Points", "Correct", "Answered", "Asked", "Accuracy %", "Avg time (s)", ...report.questions.map((q) => `Q${q.q}`)];
  const rows = report.players.map((p) => {
    const k = playerKpis(p.pid, report.questions);
    return [
      p.rank,
      p.name,
      p.score,
      k.correct,
      k.answered,
      k.asked,
      k.accuracy === null ? "" : Math.round(k.accuracy * 100),
      k.avgMs === null ? "" : (k.avgMs / 1000).toFixed(1),
      ...k.cells.map((c) => (!c ? "" : c.choice === null ? "no answer" : `${LETTERS[c.choice]} ${c.correct ? "correct" : "wrong"}`)),
    ];
  });
  return `\uFEFF${[head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}

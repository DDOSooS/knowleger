import { describe, expect, it } from "vitest";
import { playerKpis, questionAccuracy, quizKpis } from "../../shared/kpis.js";
import { addToIndex, summarizeReport } from "../../server/stats.js";

const question = (over) => ({
  q: 1,
  correctIndex: 1,
  counts: [0, 0, 0, 0],
  correct: 0,
  incorrect: 0,
  noAnswer: 0,
  avgMs: null,
  results: {},
  ...over,
});

const questions = [
  question({ q: 1, correct: 2, incorrect: 1, noAnswer: 1, avgMs: 3000, results: { a: [1, 2000, 950], b: [1, 4000, 900], c: [0, 3000, 0], d: [null, null, 0] } }),
  question({ q: 2, correctIndex: 3, correct: 1, incorrect: 0, noAnswer: 2, avgMs: 6000, results: { a: [3, 6000, 850], b: [null, null, 0], c: [null, null, 0] } }),
];

describe("KPIs", () => {
  it("quiz KPIs count every expected answer", () => {
    expect(quizKpis(questions)).toEqual({
      questions: 2,
      answers: 4,
      correct: 3,
      incorrect: 1,
      noAnswer: 3,
      accuracy: 3 / 7,
      participation: 4 / 7,
      avgMs: (3000 * 3 + 6000) / 4,
    });
    expect(quizKpis([])).toMatchObject({ accuracy: null, participation: null, avgMs: null });
    expect(questionAccuracy(questions[1])).toBe(1 / 3);
  });

  it("player KPIs have a cell per question; late joiners get null", () => {
    expect(playerKpis("a", questions)).toMatchObject({ asked: 2, answered: 2, correct: 2, accuracy: 1, avgMs: 4000 });
    const d = playerKpis("d", questions);
    expect(d.cells).toEqual([{ choice: null, ms: null, points: 0, correct: false }, null]);
    expect(d).toMatchObject({ asked: 1, answered: 0, correct: 0, accuracy: 0, avgMs: null });
  });
});

describe("reports", () => {
  const report = (id, startedAt) => ({
    id,
    quizId: "quiz1",
    quizTitle: "Quiz 1",
    startedAt,
    endedAt: startedAt + 600_000,
    questions,
    players: [
      { name: "amina", score: 1800, rank: 1 },
      { name: "sara", score: 900, rank: 2 },
    ],
  });

  it("summarizes a report", () => {
    expect(summarizeReport(report("g1", 1000))).toMatchObject({
      id: "g1",
      questions: 2,
      players: 2,
      accuracy: 3 / 7,
      avgScore: 1350,
      winner: { name: "amina", score: 1800 },
    });
  });

  it("the index is newest first and keeps at most `max` reports", () => {
    let index = [];
    const dropped = [];
    for (let i = 1; i <= 5; i++) {
      const result = addToIndex(index, report(`g${i}`, i), 3);
      index = result.index;
      dropped.push(...result.removed);
    }
    expect(index.map((r) => r.id)).toEqual(["g5", "g4", "g3"]);
    expect(dropped).toEqual(["g1", "g2"]);
  });
});

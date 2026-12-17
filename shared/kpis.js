// KPIs of a game, from its question records (the live statistics or a report).
// Used by the server (report summaries) and the dashboard.
//
// A question record: { q, correctIndex, counts, correct, incorrect, noAnswer, avgMs,
//   results: { <pid>: [choice | null, ms | null, points] } }
// Only players who could answer the question have a result.

// Fractions are 0 to 1, or null when there is nothing to measure yet.
export function quizKpis(questions) {
  let correct = 0;
  let incorrect = 0;
  let noAnswer = 0;
  let timeSum = 0;
  for (const q of questions) {
    correct += q.correct;
    incorrect += q.incorrect;
    noAnswer += q.noAnswer;
    timeSum += (q.avgMs ?? 0) * (q.correct + q.incorrect);
  }
  const answers = correct + incorrect;
  const expected = answers + noAnswer;
  return {
    questions: questions.length,
    answers,
    correct,
    incorrect,
    noAnswer,
    accuracy: expected ? correct / expected : null,
    participation: expected ? answers / expected : null,
    avgMs: answers ? timeSum / answers : null,
  };
}

export function questionAccuracy(question) {
  const expected = question.correct + question.incorrect + question.noAnswer;
  return expected ? question.correct / expected : null;
}

// One player's row: a cell per question (null when the player couldn't answer it).
export function playerKpis(pid, questions) {
  let asked = 0;
  let answered = 0;
  let correct = 0;
  let timeSum = 0;
  const cells = questions.map((q) => {
    const result = q.results?.[pid];
    if (!result) return null;
    const [choice, ms, points] = result;
    asked += 1;
    if (choice !== null) {
      answered += 1;
      timeSum += ms ?? 0;
    }
    const ok = choice !== null && choice === q.correctIndex;
    if (ok) correct += 1;
    return { choice, ms, points, correct: ok };
  });
  return {
    cells,
    asked,
    answered,
    correct,
    accuracy: asked ? correct / asked : null,
    avgMs: answered ? timeSum / answered : null,
  };
}

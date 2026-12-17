// Statistics of the game being played (quiz:stats) and the report kept when a game
// ends. Pure functions: routes.js calls them when tick() changes the phase.

import { isEligible, rankPlayers } from "./game.js";
import { quizKpis } from "../shared/kpis.js";

// A new record when a game starts.
export function newStats(game, now) {
  return {
    quizId: game.quizId,
    quizTitle: game.quizTitle,
    seconds: game.seconds,
    total: game.total,
    startedAt: now,
    questions: [],
  };
}

/**
 * Adds the question that just ended. `game` is the state before the reveal (phase
 * "question"), `players` the players after scoring, `answers` pid → { choice, at }.
 * The record keeps the question text and the correct answer: it is admin-only.
 */
export function recordQuestion(stats, game, quiz, players, answers) {
  const item = quiz.questions[game.q - 1];
  const totalMs = game.seconds * 1000;
  const counts = [0, 0, 0, 0];
  const results = {};
  let correct = 0;
  let incorrect = 0;
  let noAnswer = 0;
  let timeSum = 0;

  for (const p of players) {
    if (!isEligible(p, game.q)) continue;
    const a = answers[p.pid];
    const choice = p.last?.q === game.q ? p.last.choice : null;
    if (choice === null || !a) {
      noAnswer += 1;
      results[p.pid] = [null, null, 0];
      continue;
    }
    const ms = Math.min(Math.max(a.at - game.startedAt, 0), totalMs);
    counts[choice] += 1;
    timeSum += ms;
    if (choice === item.answer) correct += 1;
    else incorrect += 1;
    results[p.pid] = [choice, ms, p.last.points];
  }

  const answered = correct + incorrect;
  const record = {
    q: game.q,
    section: item.section ?? null,
    text: item.question,
    code: item.code ?? null,
    options: item.options,
    correctIndex: item.answer,
    counts,
    correct,
    incorrect,
    noAnswer,
    avgMs: answered ? Math.round(timeSum / answered) : null,
    results,
  };
  return { ...stats, questions: [...stats.questions.filter((r) => r.q !== game.q), record] };
}

// The report of a finished game: the statistics plus every accepted player.
export function buildReport(stats, game, players, now) {
  const ranked = rankPlayers(players.filter((p) => p.status === "accepted"));
  return {
    id: `g${stats.startedAt.toString(36)}`,
    quizId: stats.quizId,
    quizTitle: stats.quizTitle,
    seconds: stats.seconds,
    total: game.total,
    startedAt: stats.startedAt,
    endedAt: now,
    questions: stats.questions,
    players: ranked.map((p, i) => ({
      pid: p.pid,
      name: p.name,
      score: p.score,
      rank: i + 1,
      timeUsed: p.timeUsed,
      fromQ: p.fromQ,
    })),
  };
}

// What the reports list shows.
export function summarizeReport(report) {
  const kpis = quizKpis(report.questions);
  const winner = report.players[0];
  return {
    id: report.id,
    quizId: report.quizId,
    quizTitle: report.quizTitle,
    startedAt: report.startedAt,
    endedAt: report.endedAt,
    questions: report.questions.length,
    players: report.players.length,
    accuracy: kpis.accuracy,
    participation: kpis.participation,
    avgMs: kpis.avgMs,
    avgScore: report.players.length ? Math.round(report.players.reduce((sum, p) => sum + p.score, 0) / report.players.length) : 0,
    winner: winner ? { name: winner.name, score: winner.score } : null,
  };
}

// Adds a report to the newest-first index; returns the new index and the ids to drop.
export function addToIndex(index, report, max) {
  const list = [summarizeReport(report), ...index.filter((s) => s.id !== report.id)];
  return { index: list.slice(0, max), removed: list.slice(max).map((s) => s.id) };
}

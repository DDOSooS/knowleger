// Pure game logic: no I/O, no clocks, no randomness. Every function takes the
// current time as `now` and returns new objects instead of changing its inputs.
// See ARCHITECTURE.md for the state machine.
//
// Player record:
//   { pid, name, status, score, timeUsed, joinedAt, fromQ, last, rank }
//   status:   "pending" | "accepted" | "rejected"
//   timeUsed: total answer time in ms (tie-breaker)
//   fromQ:    first question this player can answer (late joiners skip the current one)
//   last:     { q, choice, correct, points } for the last question played, or null

import { ANSWER_GRACE_MS, AUTO_NEXT_MS, GET_READY_MS, REVEAL_MS, SETTLE_MS } from "./config.js";

export class GameError extends Error {
  constructor(code, message, status = 409) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

// ---------------------------------------------------------------- game setup

// `quiz` is a catalog entry: { id, title, count, seconds }.
export function createGame(quiz) {
  return selectQuiz(
    {
      phase: "lobby",
      quizId: null,
      quizTitle: "",
      q: 0,
      total: 0,
      seconds: 40,
      startedAt: null,
      deadline: null,
      phaseEndsAt: null,
      question: null,
      acceptedCount: 0,
      autoAccept: false,
      autoNext: false,
      reveal: null,
      top3: [],
      version: 0,
    },
    quiz,
  );
}

// Selects a quiz (catalog entry) for the next game, or refreshes its title and size.
export function selectQuiz(game, quiz) {
  if (!quiz) throw new GameError("unknown_quiz", "That quiz doesn't exist anymore.", 404);
  return bump({ ...game, quizId: quiz.id, quizTitle: quiz.title, total: quiz.count, seconds: quiz.seconds });
}

function bump(game) {
  return { ...game, version: (game.version ?? 0) + 1 };
}

// ---------------------------------------------------------------- players

export function newPlayer({ pid, name, now, game }) {
  return {
    pid,
    name,
    status: game?.autoAccept ? "accepted" : "pending",
    score: 0,
    timeUsed: 0,
    joinedAt: now,
    fromQ: (game?.q ?? 0) + 1,
    last: null,
    rank: null,
  };
}

function accept(player, game) {
  if (player.status === "accepted") return player;
  return { ...player, status: "accepted", fromQ: game.q + 1 };
}

function resetPlayer(player) {
  return { ...player, score: 0, timeUsed: 0, fromQ: 1, last: null, rank: null };
}

export function isEligible(player, q) {
  return player.status === "accepted" && player.fromQ <= q;
}

export function countAccepted(players) {
  return players.filter((p) => p.status === "accepted").length;
}

// ---------------------------------------------------------------- scoring and ranking

// Correct: 500 to 1,000 points, faster is more. Wrong or no answer: 0.
export function questionPoints(elapsedMs, seconds) {
  const total = seconds * 1000;
  const elapsed = Math.min(Math.max(elapsedMs, 0), total);
  return Math.round(500 + 500 * (1 - elapsed / total));
}

// Higher score first; ties go to the lower total answer time, then the earlier join.
export function compareRank(a, b) {
  return (
    b.score - a.score ||
    a.timeUsed - b.timeUsed ||
    a.joinedAt - b.joinedAt ||
    (a.pid < b.pid ? -1 : a.pid > b.pid ? 1 : 0)
  );
}

export function rankPlayers(players) {
  return players.filter((p) => p.status === "accepted").sort(compareRank);
}

// Returns the same players (same order) with `rank` set; only accepted players get a rank.
export function withRanks(players) {
  const ranks = new Map(rankPlayers(players).map((p, i) => [p.pid, i + 1]));
  return players.map((p) => {
    const rank = ranks.get(p.pid) ?? null;
    return p.rank === rank ? p : { ...p, rank };
  });
}

export function top3(players) {
  return rankPlayers(players)
    .slice(0, 3)
    .map((p, i) => ({ rank: i + 1, name: p.name, score: p.score }));
}

// ---------------------------------------------------------------- tick

export function everyoneAnswered(game, players, answers) {
  const eligible = players.filter((p) => isEligible(p, game.q));
  return eligible.length > 0 && eligible.every((p) => answers[p.pid] !== undefined);
}

// True when tick() would change the phase. Cheap: needs only answer pids, not choices.
export function isDue(game, now, { players = [], answers = {} } = {}) {
  switch (game.phase) {
    case "get_ready":
      return now >= game.phaseEndsAt;
    case "question":
      return now >= game.deadline + ANSWER_GRACE_MS + SETTLE_MS || everyoneAnswered(game, players, answers);
    case "reveal":
      return now >= game.phaseEndsAt;
    case "top3":
      return game.autoNext && game.phaseEndsAt !== null && now >= game.phaseEndsAt;
    default:
      return false;
  }
}

/**
 * The only place where the phase changes.
 *
 * tick(game, now, { quiz, players, answers, command }) → { game, players }
 *   quiz:     the active quiz with answers ({ title, seconds, questions }); needed to
 *             start or end a question
 *   players:  every player record
 *   answers:  pid → { choice, at } for the current question
 *   command:  optional admin command: "start", "next" or "new_game"
 *
 * Returns the next game state and the full player list (changed records are new
 * objects). Without a command, only time-based transitions apply, one per call.
 */
export function tick(game, now, { quiz = null, players = [], answers = {}, command = null } = {}) {
  const unchanged = { game, players };

  switch (command) {
    case null:
      break;
    case "new_game":
      return { game: bump(resetGame(game)), players: players.map(resetPlayer) };
    case "start": {
      if (game.phase !== "lobby") throw new GameError("wrong_phase", "The quiz has already started.");
      if (countAccepted(players) === 0) throw new GameError("no_players", "Accept at least one player first.");
      return {
        game: bump({ ...resetGame(game), phase: "get_ready", phaseEndsAt: now + GET_READY_MS }),
        players: players.map(resetPlayer),
      };
    }
    case "next":
      if (game.phase === "question") return endQuestion(game, now, quiz, players, answers);
      if (game.phase === "reveal") return { game: afterReveal(game, now), players };
      if (game.phase === "top3") return { game: startQuestion(game, now, quiz), players };
      throw new GameError("wrong_phase", "There is nothing to skip right now.");
    default:
      throw new GameError("unknown_action", `Unknown command "${command}".`, 400);
  }

  if (!isDue(game, now, { players, answers })) return unchanged;

  switch (game.phase) {
    case "get_ready":
      return { game: startQuestion(game, now, quiz), players };
    case "question":
      return endQuestion(game, now, quiz, players, answers);
    case "reveal":
      return { game: afterReveal(game, now), players };
    case "top3":
      return { game: startQuestion(game, now, quiz), players };
    default:
      return unchanged;
  }
}

function resetGame(game) {
  return {
    ...game,
    phase: "lobby",
    q: 0,
    startedAt: null,
    deadline: null,
    phaseEndsAt: null,
    question: null,
    reveal: null,
    top3: [],
  };
}

function requireQuestion(quiz, q) {
  const item = quiz?.questions?.[q - 1];
  if (!item) throw new Error(`tick() needs the active quiz to reach question ${q}.`);
  return item;
}

function startQuestion(game, now, quiz) {
  const q = game.q + 1;
  const item = requireQuestion(quiz, q);
  const deadline = now + game.seconds * 1000;
  return bump({
    ...game,
    phase: "question",
    q,
    startedAt: now,
    deadline,
    phaseEndsAt: deadline,
    // Public copy of the question: never the answer.
    question: { section: item.section, text: item.question, code: item.code, options: item.options },
    reveal: null,
  });
}

function endQuestion(game, now, quiz, players, answers) {
  const item = requireQuestion(quiz, game.q);
  const totalMs = game.seconds * 1000;
  const counts = [0, 0, 0, 0];

  const scored = players.map((p) => {
    if (!isEligible(p, game.q)) return p;
    const a = answers[p.pid];
    if (a && Number.isInteger(a.choice) && a.choice >= 0 && a.choice <= 3) {
      counts[a.choice] += 1;
      const elapsed = Math.min(Math.max(a.at - game.startedAt, 0), totalMs);
      const correct = a.choice === item.answer;
      const points = correct ? questionPoints(elapsed, game.seconds) : 0;
      return {
        ...p,
        score: p.score + points,
        timeUsed: p.timeUsed + elapsed,
        last: { q: game.q, choice: a.choice, correct, points },
      };
    }
    return { ...p, timeUsed: p.timeUsed + totalMs, last: { q: game.q, choice: null, correct: false, points: 0 } };
  });

  const ranked = withRanks(scored);
  return {
    game: bump({
      ...game,
      phase: "reveal",
      phaseEndsAt: now + REVEAL_MS,
      reveal: { correctIndex: item.answer, counts },
      top3: top3(ranked),
    }),
    players: ranked,
  };
}

function afterReveal(game, now) {
  if (game.q >= game.total) return bump({ ...game, phase: "podium", phaseEndsAt: null });
  return bump({ ...game, phase: "top3", phaseEndsAt: game.autoNext ? now + AUTO_NEXT_MS : null });
}

// ---------------------------------------------------------------- host poll

// What the dashboard poll should fix up besides the phase: pending players while
// Auto-accept is on (a join can race with the switch), and a stale acceptedCount.
export function needsAdvance(game, now, { players = [], answers = {} } = {}) {
  return (
    isDue(game, now, { players, answers }) ||
    (game.autoAccept && players.some((p) => p.status === "pending")) ||
    game.acceptedCount !== countAccepted(players)
  );
}

// Run by GET /api/host/state under the lock.
export function advance(game, now, { quiz, players = [], answers = {} } = {}) {
  let list = players;
  if (game.autoAccept) list = list.map((p) => (p.status === "pending" ? accept(p, game) : p));
  const result = tick(game, now, { quiz, players: list, answers });
  return withCount(result.game, result.players);
}

function withCount(game, players) {
  const acceptedCount = countAccepted(players);
  return { game: game.acceptedCount === acceptedCount ? game : bump({ ...game, acceptedCount }), players };
}

// ---------------------------------------------------------------- admin actions

/**
 * applyAction({ game, players, quiz, answers, catalog }, action, params, now)
 *   → { game, players, removed, clearAnswers }
 *
 * `players` is the full list after the action; `removed` lists pids to delete.
 * Phase changes go through tick().
 */
export function applyAction({ game, players, quiz = null, answers = {}, catalog = [] }, action, params = {}, now) {
  const find = (pid) => {
    const player = players.find((p) => p.pid === pid);
    if (!player) throw new GameError("unknown_player", "That player is no longer here.", 404);
    return player;
  };
  const replace = (next) => players.map((p) => (p.pid === next.pid ? next : p));
  const done = (g, list, extra = {}) => ({ ...withCount(g, list), removed: [], clearAnswers: false, ...extra });

  switch (action) {
    case "accept":
      return done(game, replace(accept(find(params.pid), game)));

    case "reject": {
      const player = find(params.pid);
      if (player.status === "rejected") return done(game, players);
      if (player.status !== "pending") {
        throw new GameError("wrong_status", "Only waiting players can be rejected. Remove the player instead.");
      }
      return done(game, replace({ ...player, status: "rejected" }));
    }

    case "accept_all":
      return done(game, players.map((p) => (p.status === "pending" ? accept(p, game) : p)));

    case "auto_accept": {
      const value = params.value === true;
      const list = value ? players.map((p) => (p.status === "pending" ? accept(p, game) : p)) : players;
      return done(game.autoAccept === value ? game : bump({ ...game, autoAccept: value }), list);
    }

    case "kick": {
      const player = find(params.pid);
      return done(game, players.filter((p) => p.pid !== player.pid), { removed: [player.pid] });
    }

    case "select_quiz":
      if (game.phase !== "lobby") throw new GameError("wrong_phase", "Pick the quiz in the lobby, before you start.");
      return done(selectQuiz(game, catalog.find((q) => q.id === params.quizId)), players);

    case "auto_next": {
      const value = params.value === true;
      let next = { ...game, autoNext: value };
      if (game.phase === "top3") next.phaseEndsAt = value ? now + AUTO_NEXT_MS : null;
      return done(bump(next), players);
    }

    case "start":
    case "next":
    case "new_game": {
      const result = tick(game, now, { quiz, players, answers, command: action });
      return done(result.game, result.players, { clearAnswers: action !== "next" });
    }

    case "clear_players": {
      const result = tick(game, now, { quiz, players: [], answers: {}, command: "new_game" });
      return done(result.game, [], { removed: players.map((p) => p.pid), clearAnswers: true });
    }

    default:
      throw new GameError("unknown_action", `Unknown action "${action}".`, 400);
  }
}

// ---------------------------------------------------------------- views

const SHOWS_QUESTION = new Set(["question", "reveal"]);
const SHOWS_TOP3 = new Set(["reveal", "top3", "podium"]);

// What every client may see. Never contains the answer before the reveal.
export function publicState(game) {
  return {
    phase: game.phase,
    quizTitle: game.quizTitle,
    q: game.q,
    total: game.total,
    seconds: game.seconds,
    startedAt: game.startedAt,
    deadline: game.deadline,
    phaseEndsAt: game.phaseEndsAt,
    question: SHOWS_QUESTION.has(game.phase) ? game.question : null,
    reveal: game.phase === "reveal" ? game.reveal : null,
    top3: SHOWS_TOP3.has(game.phase) ? game.top3 : [],
    playerCount: game.acceptedCount,
  };
}

// `answered` is the player's marker { startedAt, choice } from POST /api/answer.
export function playerView(game, player, answered) {
  if (!player) return null;
  const thisQuestion = Boolean(answered && game.startedAt !== null && answered.startedAt === game.startedAt);
  return {
    name: player.name,
    status: player.status,
    score: player.score,
    rank: player.rank,
    fromQ: player.fromQ,
    answeredThisQuestion: thisQuestion,
    choice: thisQuestion ? answered.choice : null,
    last: player.last,
  };
}

// `catalog` lists every quiz: built-in ones first, then the library. `stats` (the
// game statistics, admin-only) is included when it was loaded.
export function hostView(game, players, answers, catalog, stats = undefined) {
  const byJoin = (a, b) => a.joinedAt - b.joinedAt;
  const newestFirst = (a, b) => b.joinedAt - a.joinedAt;
  const pick = ({ pid, name, joinedAt }) => ({ pid, name, joinedAt });
  return {
    ...publicState(game),
    players: {
      pending: players.filter((p) => p.status === "pending").sort(newestFirst).map(pick),
      accepted: players
        .filter((p) => p.status === "accepted")
        .sort(byJoin)
        .map((p) => ({ ...pick(p), score: p.score, rank: p.rank })),
      rejected: players.filter((p) => p.status === "rejected").sort(newestFirst).map(pick),
    },
    answeredCount:
      game.phase === "question"
        ? players.filter((p) => isEligible(p, game.q) && answers[p.pid] !== undefined).length
        : game.phase === "reveal"
          ? game.reveal.counts.reduce((sum, n) => sum + n, 0)
          : 0,
    autoAccept: game.autoAccept,
    autoNext: game.autoNext,
    quizzes: catalog,
    quizId: game.quizId,
    statsVersion: game.statsVersion ?? 0,
    reportId: game.reportId ?? null,
    ...(stats === undefined ? {} : { stats }),
  };
}

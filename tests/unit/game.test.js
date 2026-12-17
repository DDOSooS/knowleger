import { describe, expect, it } from "vitest";
import {
  GameError,
  advance,
  applyAction,
  createGame,
  hostView,
  isDue,
  needsAdvance,
  newPlayer,
  playerView,
  publicState,
  questionPoints,
  tick,
  top3,
} from "../../server/game.js";

const T0 = 1_765_942_800_000;
const quiz = {
  title: "Test quiz",
  seconds: 40,
  questions: [
    { id: "a", section: "Data types", question: "Q1?", code: "print(1)", options: ["1", "2", "3", "4"], answer: 0 },
    { id: "b", section: null, question: "Q2?", code: null, options: ["a", "b", "c", "d"], answer: 2 },
  ],
};
const catalog = [
  { id: "test", title: "Test quiz", count: 2, seconds: 40, builtIn: true },
  { id: "other", title: "Other", count: 2, seconds: 20, builtIn: false },
];

let seq = 0;
const player = (name, over = {}) => ({
  ...newPlayer({ pid: `p${name}`, name, now: T0 + seq++, game: { autoAccept: true, q: 0 } }),
  ...over,
});

function lobby(over = {}) {
  return { ...createGame(catalog[0]), ...over };
}

// Plays from the lobby to the first question at time T0 + 5 s.
function toQuestion(players, game = lobby()) {
  let r = tick(game, T0, { players, command: "start" });
  expect(r.game.phase).toBe("get_ready");
  r = tick(r.game, T0 + 5000, { quiz, players: r.players });
  expect(r.game.phase).toBe("question");
  return r;
}

describe("tick: phases", () => {
  it("get_ready becomes question after 5 s", () => {
    const players = [player("amina")];
    const start = tick(lobby(), T0, { players, command: "start" });
    expect(tick(start.game, T0 + 4999, { quiz, players }).game).toBe(start.game);

    const { game } = tick(start.game, T0 + 5000, { quiz, players });
    expect(game).toMatchObject({ phase: "question", q: 1, startedAt: T0 + 5000, deadline: T0 + 5000 + 40_000 });
    expect(game.question).toEqual({ section: "Data types", text: "Q1?", code: "print(1)", options: ["1", "2", "3", "4"] });
  });

  it("question becomes reveal at the deadline (after the answer grace and settle time)", () => {
    const { game, players } = toQuestion([player("amina")]);
    expect(tick(game, game.deadline, { quiz, players }).game.phase).toBe("question");
    expect(tick(game, game.deadline + 999, { quiz, players }).game.phase).toBe("question");
    const r = tick(game, game.deadline + 1000, { quiz, players });
    expect(r.game.phase).toBe("reveal");
    expect(r.game.reveal).toEqual({ correctIndex: 0, counts: [0, 0, 0, 0] });
  });

  it("question becomes reveal early when every accepted player has answered", () => {
    const pending = player("omar", { status: "pending" });
    const { game, players } = toQuestion([player("amina"), player("sara"), pending]);
    const now = game.startedAt + 3000;
    const one = { pamina: { choice: 0, at: now } };
    expect(tick(game, now, { quiz, players, answers: one }).game.phase).toBe("question");

    // Pending players don't count.
    const both = { ...one, psara: { choice: 1, at: now } };
    const r = tick(game, now, { quiz, players, answers: both });
    expect(r.game.phase).toBe("reveal");
    expect(r.game.reveal.counts).toEqual([1, 1, 0, 0]);
  });

  it("does not end a question early when nobody can answer", () => {
    const { game } = toQuestion([player("amina")]);
    expect(isDue(game, game.startedAt + 1000, { players: [], answers: {} })).toBe(false);
  });

  it("reveal becomes top3 after 6 s, or podium after the last question", () => {
    let r = toQuestion([player("amina")]);
    r = tick(r.game, r.game.startedAt + 1000, { quiz, players: r.players, command: "next" });
    expect(r.game.phase).toBe("reveal");
    const revealAt = r.game.phaseEndsAt - 6000;
    expect(tick(r.game, revealAt + 5999, { quiz, players: r.players }).game.phase).toBe("reveal");
    r = tick(r.game, revealAt + 6000, { quiz, players: r.players });
    expect(r.game.phase).toBe("top3");

    // Last question → podium.
    r = tick(r.game, T0 + 60_000, { quiz, players: r.players, command: "next" });
    expect(r.game).toMatchObject({ phase: "question", q: 2 });
    r = tick(r.game, T0 + 61_000, { quiz, players: r.players, command: "next" });
    r = tick(r.game, T0 + 67_000, { quiz, players: r.players });
    expect(r.game).toMatchObject({ phase: "podium", phaseEndsAt: null });
  });

  it("top3 waits for next, or moves on after 8 s with auto-advance", () => {
    let r = toQuestion([player("amina")]);
    r = tick(r.game, T0 + 6000, { quiz, players: r.players, command: "next" });
    r = tick(r.game, T0 + 12_000, { quiz, players: r.players });
    expect(r.game).toMatchObject({ phase: "top3", phaseEndsAt: null });
    expect(tick(r.game, T0 + 600_000, { quiz, players: r.players }).game.phase).toBe("top3");

    // Turning auto-advance on in top3 starts the 8 s timer.
    const auto = applyAction({ game: r.game, players: r.players }, "auto_next", { value: true }, T0 + 20_000);
    expect(auto.game.phaseEndsAt).toBe(T0 + 28_000);
    expect(tick(auto.game, T0 + 27_999, { quiz, players: r.players }).game.phase).toBe("top3");
    expect(tick(auto.game, T0 + 28_000, { quiz, players: r.players }).game).toMatchObject({ phase: "question", q: 2 });

    // With auto-advance already on, reveal → top3 sets the timer.
    const on = tick({ ...r.game, phase: "reveal", autoNext: true, phaseEndsAt: T0 + 30_000 }, T0 + 30_000, { quiz, players: r.players });
    expect(on.game).toMatchObject({ phase: "top3", phaseEndsAt: T0 + 38_000 });
  });

  it("calling tick twice with the same now changes nothing the second time", () => {
    const players = [player("amina"), player("sara")];
    let r = toQuestion(players);
    const answers = { pamina: { choice: 0, at: r.game.startedAt + 1000 }, psara: { choice: 2, at: r.game.startedAt + 2000 } };
    for (const now of [r.game.deadline + 1000, r.game.deadline + 7000, r.game.deadline + 9000]) {
      const first = tick(r.game, now, { quiz, players: r.players, answers });
      const second = tick(first.game, now, { quiz, players: first.players, answers });
      expect(second.game).toBe(first.game);
      expect(second.players).toBe(first.players);
      r = first;
    }
  });

  it("start needs the lobby and at least one accepted player", () => {
    expect(() => tick(lobby(), T0, { players: [player("x", { status: "pending" })], command: "start" })).toThrow("Accept at least one player first.");
    const { game } = toQuestion([player("amina")]);
    expect(() => tick(game, T0, { players: [], command: "start" })).toThrowError(GameError);
  });

  it("next ends the timer, skips the reveal pause, or starts the next question", () => {
    let r = toQuestion([player("amina")]);
    r = tick(r.game, r.game.startedAt + 100, { quiz, players: r.players, command: "next" });
    expect(r.game.phase).toBe("reveal");
    r = tick(r.game, r.game.startedAt + 200, { quiz, players: r.players, command: "next" });
    expect(r.game.phase).toBe("top3");
    r = tick(r.game, r.game.startedAt + 300, { quiz, players: r.players, command: "next" });
    expect(r.game).toMatchObject({ phase: "question", q: 2 });
    expect(() => tick(lobby(), T0, { command: "next" })).toThrow(GameError);
  });

  it("new_game goes back to the lobby, keeps players and resets scores", () => {
    let r = toQuestion([player("amina")]);
    r = tick(r.game, r.game.startedAt + 1000, { quiz, players: r.players, answers: { pamina: { choice: 0, at: r.game.startedAt } }, command: "next" });
    expect(r.players[0].score).toBe(1000);
    r = tick(r.game, T0 + 99_000, { players: r.players, command: "new_game" });
    expect(r.game).toMatchObject({ phase: "lobby", q: 0, question: null, reveal: null, top3: [] });
    expect(r.players[0]).toMatchObject({ name: "amina", score: 0, timeUsed: 0, last: null, rank: null, fromQ: 1 });
  });
});

describe("scoring and ranking", () => {
  it("scores 1,000 at 0 s, 500 at 40 s, 0 for wrong or no answer", () => {
    expect(questionPoints(0, 40)).toBe(1000);
    expect(questionPoints(20_000, 40)).toBe(750);
    expect(questionPoints(40_000, 40)).toBe(500);
    expect(questionPoints(40_400, 40)).toBe(500); // within the grace

    const players = [player("fast"), player("slow"), player("wrong"), player("none")];
    let r = toQuestion(players);
    const s = r.game.startedAt;
    const answers = {
      pfast: { choice: 0, at: s },
      pslow: { choice: 0, at: s + 40_000 },
      pwrong: { choice: 3, at: s + 1000 },
    };
    r = tick(r.game, r.game.deadline + 1000, { quiz, players: r.players, answers });
    const byName = Object.fromEntries(r.players.map((p) => [p.name, p]));
    expect(byName.fast).toMatchObject({ score: 1000, rank: 1, last: { q: 1, choice: 0, correct: true, points: 1000 } });
    expect(byName.slow).toMatchObject({ score: 500, rank: 2, last: { q: 1, choice: 0, correct: true, points: 500 } });
    expect(byName.wrong).toMatchObject({ score: 0, last: { q: 1, choice: 3, correct: false, points: 0 } });
    expect(byName.none).toMatchObject({ score: 0, timeUsed: 40_000, last: { q: 1, choice: null, correct: false, points: 0 } });
    expect(r.game.top3).toEqual([
      { rank: 1, name: "fast", score: 1000 },
      { rank: 2, name: "slow", score: 500 },
      { rank: 3, name: "wrong", score: 0 },
    ]);
  });

  it("breaks ties by lower total answer time, then earlier join", () => {
    const a = player("a", { score: 900, timeUsed: 5000, joinedAt: 3 });
    const b = player("b", { score: 900, timeUsed: 4000, joinedAt: 2 });
    const c = player("c", { score: 900, timeUsed: 4000, joinedAt: 1 });
    const d = player("d", { score: 950, timeUsed: 9000, joinedAt: 4 });
    expect(top3([a, b, c, d]).map((p) => p.name)).toEqual(["d", "c", "b"]);
  });

  it("late joiners start with 0 and only score from the next question", () => {
    let r = toQuestion([player("amina")]);
    // Omar joins (auto-accept) during question 1.
    const late = newPlayer({ pid: "pomar", name: "omar", now: r.game.startedAt + 1000, game: { ...r.game, autoAccept: true } });
    expect(late).toMatchObject({ status: "accepted", score: 0, fromQ: 2 });
    const players = [...r.players, late];

    // His answer to question 1 doesn't count, and he doesn't block the early end.
    const answers = { pamina: { choice: 0, at: r.game.startedAt + 1000 }, pomar: { choice: 0, at: r.game.startedAt + 1000 } };
    r = tick(r.game, r.game.startedAt + 2000, { quiz, players, answers });
    expect(r.game.phase).toBe("reveal");
    expect(r.game.reveal.counts).toEqual([1, 0, 0, 0]);
    const omar = r.players.find((p) => p.name === "omar");
    expect(omar).toMatchObject({ score: 0, last: null, rank: 2 });

    // He plays question 2.
    r = tick(r.game, T0 + 50_000, { quiz, players: r.players, command: "next" });
    r = tick(r.game, T0 + 51_000, { quiz, players: r.players, command: "next" });
    expect(r.game.q).toBe(2);
    r = tick(r.game, r.game.startedAt, { quiz, players: r.players, answers: { pomar: { choice: 2, at: r.game.startedAt } }, command: "next" });
    expect(r.players.find((p) => p.name === "omar")).toMatchObject({ score: 1000, last: { q: 2, correct: true } });
  });

  it("top3 has fewer than 3 rows when fewer than 3 players are accepted", () => {
    expect(top3([player("a"), player("b"), player("c", { status: "pending" })])).toHaveLength(2);
    expect(top3([])).toEqual([]);
  });
});

describe("approval", () => {
  it("a join is pending when Auto-accept is off, accepted when it is on", () => {
    expect(newPlayer({ pid: "px", name: "x", now: T0, game: lobby() }).status).toBe("pending");
    expect(newPlayer({ pid: "px", name: "x", now: T0, game: lobby({ autoAccept: true }) }).status).toBe("accepted");
    expect(newPlayer({ pid: "px", name: "x", now: T0, game: null }).status).toBe("pending");
  });

  it("turning Auto-accept on accepts everyone pending", () => {
    const players = [player("a", { status: "pending" }), player("b", { status: "pending" }), player("c", { status: "rejected" })];
    const r = applyAction({ game: lobby(), players }, "auto_accept", { value: true }, T0);
    expect(r.game.autoAccept).toBe(true);
    expect(r.players.map((p) => p.status)).toEqual(["accepted", "accepted", "rejected"]);
    expect(r.game.acceptedCount).toBe(2);
  });

  it("the dashboard poll accepts players who joined while Auto-accept was turning on", () => {
    const game = lobby({ autoAccept: true });
    const players = [player("a", { status: "pending" })];
    expect(needsAdvance(game, T0, { players })).toBe(true);
    const r = advance(game, T0, { players });
    expect(r.players[0].status).toBe("accepted");
    expect(r.game.acceptedCount).toBe(1);
    expect(needsAdvance(r.game, T0, { players: r.players })).toBe(false);
  });

  it("accept, reject, accept all and kick", () => {
    const players = [player("a", { status: "pending" }), player("b", { status: "pending" }), player("c", { status: "pending" })];
    let r = applyAction({ game: lobby(), players }, "reject", { pid: "pa" }, T0);
    expect(r.players[0].status).toBe("rejected");
    r = applyAction(r, "accept", { pid: "pa" }, T0);
    expect(r.players[0].status).toBe("accepted");
    expect(() => applyAction(r, "reject", { pid: "pa" }, T0)).toThrow("Only waiting players can be rejected");
    r = applyAction(r, "accept_all", {}, T0);
    expect(r.game.acceptedCount).toBe(3);
    r = applyAction(r, "kick", { pid: "pb" }, T0);
    expect(r.removed).toEqual(["pb"]);
    expect(r.players.map((p) => p.name)).toEqual(["a", "c"]);
    expect(r.game.acceptedCount).toBe(2);
    expect(() => applyAction(r, "kick", { pid: "pb" }, T0)).toThrow("no longer here");
  });

  it("clear_players removes everyone and goes back to the lobby", () => {
    const r0 = toQuestion([player("a"), player("b")]);
    const r = applyAction({ game: r0.game, players: r0.players, quiz }, "clear_players", {}, T0 + 9000);
    expect(r.game).toMatchObject({ phase: "lobby", acceptedCount: 0 });
    expect(r.players).toEqual([]);
    expect(r.removed).toEqual(["pa", "pb"]);
    expect(r.clearAnswers).toBe(true);
  });

  it("select_quiz works only in the lobby", () => {
    const r = applyAction({ game: lobby(), players: [], catalog }, "select_quiz", { quizId: "other" }, T0);
    expect(r.game).toMatchObject({ quizId: "other", quizTitle: "Other", seconds: 20, total: 2 });
    expect(() => applyAction({ game: lobby(), players: [], catalog }, "select_quiz", { quizId: "nope" }, T0)).toThrow(GameError);
    const { game, players } = toQuestion([player("a")]);
    expect(() => applyAction({ game, players }, "select_quiz", { quizId: "other" }, T0)).toThrow("Pick the quiz in the lobby");
  });
});

describe("views", () => {
  it("never sends the correct answer before the reveal", () => {
    const { game, players } = toQuestion([player("amina")]);
    const pub = JSON.stringify(publicState(game));
    expect(pub).not.toContain("answer");
    expect(pub).not.toContain("correct");
    expect(publicState(game).reveal).toBeNull();
    expect(JSON.stringify(hostView(game, players, {}, catalog))).not.toContain("correct");

    const revealed = tick(game, game.deadline + 1000, { quiz, players }).game;
    expect(publicState(revealed).reveal.correctIndex).toBe(0);
  });

  it("question and reveal appear only in their phases", () => {
    const r = toQuestion([player("amina")]);
    const top = tick(tick(r.game, T0 + 6000, { quiz, players: r.players, command: "next" }).game, T0 + 7000, { quiz, players: r.players, command: "next" }).game;
    expect(top.phase).toBe("top3");
    expect(publicState(top)).toMatchObject({ question: null, reveal: null });
    expect(publicState(top).top3).toHaveLength(1);
    expect(publicState(lobby()).top3).toEqual([]);
  });

  it("tells a player whether they answered this question", () => {
    const { game, players } = toQuestion([player("amina")]);
    const me = playerView(game, players[0], { startedAt: game.startedAt, choice: 2 });
    expect(me).toMatchObject({ answeredThisQuestion: true, choice: 2, status: "accepted" });
    const stale = playerView(game, players[0], { startedAt: game.startedAt - 99, choice: 2 });
    expect(stale).toMatchObject({ answeredThisQuestion: false, choice: null });
    expect(playerView(game, null, null)).toBeNull();
  });

  it("lists pending players newest first for the dashboard", () => {
    const players = [player("old", { status: "pending", joinedAt: 1 }), player("new", { status: "pending", joinedAt: 2 }), player("in")];
    const view = hostView(lobby(), players, {}, catalog);
    expect(view.players.pending.map((p) => p.name)).toEqual(["new", "old"]);
    expect(view.players.accepted.map((p) => p.name)).toEqual(["in"]);
    expect(view).toMatchObject({ quizId: "test", quizzes: catalog, autoAccept: false, autoNext: false });
  });
});

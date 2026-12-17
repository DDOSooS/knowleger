// End-to-end tests of server/routes.js and server/store.js, with an in-memory Redis
// and a fake clock. The same checks run against a real server in tests/api/.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handle } from "../../server/routes.js";
import { setRedis } from "../../server/store.js";
import { MemoryRedis } from "../../scripts/memory-redis.js";
import { adminConfig, createSession } from "../../server/auth.js";

const EMAIL = "teacher@example.com";
const PASSWORD = "correct horse battery staple";
const T0 = Date.UTC(2026, 11, 17, 9, 0, 0);
const quiz1 = JSON.parse(readFileSync(new URL("../../questions/quiz1.json", import.meta.url), "utf8"));
const answerOf = (q) => quiz1.quizzes.quiz1.questions[q - 1].answer;

let redis;

// `auth` signs the request with a fresh session token (or `token`).
async function call(method, path, body, { auth = false, token = null, headers = {}, viaRewrite = true } = {}) {
  const [route, query = ""] = path.split("?");
  const url = viaRewrite
    ? `http://localhost/api?route=${route}${query ? `&${query}` : ""}`
    : `http://localhost/api/${path}`;
  const init = { method, headers: { ...headers } };
  if (auth || token) init.headers.authorization = `Bearer ${token ?? createSession(adminConfig(), Date.now()).token}`;
  if (body !== undefined) {
    init.body = typeof body === "string" ? body : JSON.stringify(body);
    init.headers["content-type"] = "application/json";
  }
  const res = await handle(new Request(url, init));
  return { status: res.status, body: await res.json(), headers: res.headers };
}

const host = () => call("GET", "host/state", undefined, { auth: true });
const action = (name, params = {}) => call("POST", "host/action", { action: name, ...params }, { auth: true });
const join = (name) => call("POST", "join", { name });
const state = (pid) => call("GET", `state?pid=${pid}`);
const answer = (pid, q, choice) => call("POST", "answer", { pid, q, choice });
const login = (email, password, headers = {}) => call("POST", "auth/login", { email, password }, { headers });

function at(ms) {
  vi.setSystemTime(T0 + ms);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(0);
  redis = new MemoryRedis();
  setRedis(redis);
  process.env.ADMIN_EMAIL = EMAIL;
  process.env.ADMIN_PASSWORD = PASSWORD;
  delete process.env.SESSION_SECRET;
  delete process.env.QUIZ_KEY_PREFIX;
});

afterEach(() => {
  vi.useRealTimers();
});

// Joins players and accepts them; returns their pids.
async function seat(...names) {
  await host();
  const pids = [];
  for (const name of names) pids.push((await join(name)).body.pid);
  await action("accept_all");
  return pids;
}

// From the lobby to question 1 (starts at T0 + 5 s).
async function startQuiz() {
  expect((await action("select_quiz", { quizId: "quiz1" })).status).toBe(200);
  expect((await action("start")).body.phase).toBe("get_ready");
  at(5000);
  const view = (await host()).body;
  expect(view.phase).toBe("question");
  return view;
}

describe("routing and responses", () => {
  it("health reports Redis", async () => {
    const res = await call("GET", "health");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, redis: true, prefix: "quiz" });
    expect(res.body.serverNow).toBe(T0);
  });

  it("routes by path as well as by the rewrite's route parameter", async () => {
    expect((await call("GET", "health", undefined, { viaRewrite: false })).body.ok).toBe(true);
    expect((await call("GET", "nope")).body.code).toBe("not_found");
    expect((await call("GET", "join")).status).toBe(405);
  });

  it("errors have a message, a code and serverNow", async () => {
    const res = await call("POST", "join", { name: "   " });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Type a nickname.", code: "name_required", serverNow: T0 });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("rejects bodies over 10 KB and bad JSON", async () => {
    expect((await call("POST", "join", { name: "x".repeat(11_000) })).body.code).toBe("too_large");
    expect((await call("POST", "join", "{nope")).body.code).toBe("bad_json");
  });
});

describe("admin sign-in", () => {
  it("signs in with the email and password, and the token opens the admin endpoints", async () => {
    const res = await login("  Teacher@Example.com ", PASSWORD);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, email: EMAIL, expiresAt: T0 + 12 * 3_600_000 });
    expect((await call("GET", "host/state", undefined, { token: res.body.token })).status).toBe(200);
  });

  it("refuses a wrong email or password with the same message", async () => {
    for (const [email, password] of [
      [EMAIL, "wrong"],
      ["other@example.com", PASSWORD],
      [EMAIL, ""],
      [undefined, undefined],
    ]) {
      const res = await login(email, password);
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({ code: "wrong_login", error: "Wrong email or password." });
      expect(res.body.token).toBeUndefined();
    }
  });

  it("admin endpoints return 401 without a valid session", async () => {
    for (const [method, path] of [
      ["GET", "host/state"],
      ["POST", "host/action"],
      ["POST", "host/questions"],
      ["GET", "host/quiz?id=quiz1"],
      ["PUT", "host/quiz"],
      ["DELETE", "host/quiz?id=quiz1"],
      ["GET", "host/reports"],
      ["GET", "host/report?id=g1"],
      ["DELETE", "host/report?id=g1"],
    ]) {
      const res = await call(method, path, method === "GET" || method === "DELETE" ? undefined : {});
      expect(res.status, path).toBe(401);
      expect(res.body.code).toBe("unauthorized");
    }
    const { token } = (await login(EMAIL, PASSWORD)).body;
    const [payload, signature] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ e: EMAIL, x: T0 + 10 ** 12 })).toString("base64url");
    for (const bad of ["nope", PASSWORD, `${forged}.${signature}`, `${payload}.${signature}x`, `${payload}`]) {
      expect((await call("GET", "host/state", undefined, { token: bad })).status, bad).toBe(401);
    }
  });

  it("sessions end after 12 hours, or when the password changes", async () => {
    const { token } = (await login(EMAIL, PASSWORD)).body;
    at(12 * 3_600_000 - 1);
    expect((await call("GET", "host/state", undefined, { token })).status).toBe(200);
    at(12 * 3_600_000);
    expect((await call("GET", "host/state", undefined, { token })).status).toBe(401);

    at(0);
    const second = (await login(EMAIL, PASSWORD)).body.token;
    process.env.ADMIN_PASSWORD = "a new password";
    expect((await call("GET", "host/state", undefined, { token: second })).status).toBe(401);
  });

  it("blocks an address for 15 minutes after 10 wrong attempts", async () => {
    const from = (ip) => ({ "x-forwarded-for": `${ip}, 10.0.0.1` });
    for (let i = 0; i < 10; i++) expect((await login(EMAIL, "wrong", from("203.0.113.7"))).status).toBe(401);
    const blocked = await login(EMAIL, PASSWORD, from("203.0.113.7"));
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe("too_many_attempts");
    expect((await login(EMAIL, PASSWORD, from("198.51.100.2"))).status).toBe(200); // another address
    at(15 * 60_000);
    expect((await login(EMAIL, PASSWORD, from("203.0.113.7"))).status).toBe(200);
  });

  it("says so when ADMIN_EMAIL or ADMIN_PASSWORD is missing", async () => {
    delete process.env.ADMIN_EMAIL;
    expect((await login(EMAIL, PASSWORD)).body.code).toBe("not_configured");
    expect((await call("GET", "host/state", undefined, { token: "x" })).status).toBe(503);
  });
});

describe("first request", () => {
  it("creates the game with the built-in quizzes in an empty Redis", async () => {
    const res = await host();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ phase: "lobby", quizId: "quiz1", total: 10, seconds: 40 });
    expect(res.body.quizzes.map((q) => [q.id, q.count, q.builtIn])).toEqual([
      ["quiz1", 10, true],
      ["quiz2_no_imports", 15, true],
      ["quiz2_with_imports", 15, true],
    ]);
    expect(redis.ttl("quiz:game")).toBe(86_400);
  });

  it("phones get a lobby state before the dashboard has opened", async () => {
    const res = await state("pnobody00000");
    expect(res.body).toMatchObject({ phase: "lobby", me: null });
  });

  it("uses QUIZ_KEY_PREFIX for every key", async () => {
    process.env.QUIZ_KEY_PREFIX = "quiztest";
    await host();
    await join("amina");
    expect([...redis.data.keys()].every((k) => k.startsWith("quiztest:"))).toBe(true);
  });
});

describe("joining and approval", () => {
  it("a join is pending until the admin accepts it", async () => {
    await host();
    const { body } = await join("  Amina  ");
    expect(body).toMatchObject({ name: "Amina", status: "pending" });
    expect(body.pid).toMatch(/^p[A-Za-z0-9]{11}$/);
    expect((await state(body.pid)).body.me.status).toBe("pending");

    const view = (await host()).body;
    expect(view.players.pending).toEqual([{ pid: body.pid, name: "Amina", joinedAt: T0 }]);
    await action("accept", { pid: body.pid });
    expect((await state(body.pid)).body.me.status).toBe("accepted");
    expect((await state(body.pid)).body.playerCount).toBe(1);
  });

  it("Auto-accept accepts new joins and everyone pending", async () => {
    await host();
    const waiting = (await join("omar")).body.pid;
    const view = (await action("auto_accept", { value: true })).body;
    expect(view.autoAccept).toBe(true);
    expect(view.players.accepted.map((p) => p.name)).toEqual(["omar"]);
    expect((await state(waiting)).body.me.status).toBe("accepted");
    expect((await join("sara")).body.status).toBe("accepted");
  });

  it("rejected players see it and can join again with another name", async () => {
    await host();
    const pid = (await join("xX_420_Xx")).body.pid;
    await action("reject", { pid });
    expect((await state(pid)).body.me.status).toBe("rejected");
    expect((await join("xx_420_xx")).body.code).toBe("name_taken");
    expect((await join("Youssef")).status).toBe(200);
    expect((await host()).body.players.rejected.map((p) => p.name)).toEqual(["xX_420_Xx"]);
  });

  it("nicknames are unique ignoring case, and kick frees the name", async () => {
    await host();
    const pid = (await join("Amina")).body.pid;
    const taken = await join("AMINA");
    expect(taken.status).toBe(409);
    expect(taken.body.code).toBe("name_taken");

    await action("kick", { pid });
    expect((await state(pid)).body.me).toBeNull();
    expect((await join("amina")).status).toBe(200);
  });

  it("limits nicknames to 20 characters and the game to 200 players", async () => {
    await host();
    expect((await join("abcdefghijklmnopqrstuvwxyz")).body.name).toBe("abcdefghijklmnopqrst");
    for (let i = 0; i < 199; i++) await join(`p${i}`);
    const full = await join("one too many");
    expect(full.status).toBe(403);
    expect(full.body.code).toBe("game_full");
  });

  it("pending and rejected players can't answer", async () => {
    const [ok] = await seat("amina");
    const pending = (await join("omar")).body.pid;
    const rejected = (await join("troll")).body.pid;
    await action("reject", { pid: rejected });
    await startQuiz();
    for (const pid of [pending, rejected, "pnobody00000"]) {
      const res = await answer(pid, 1, 0);
      expect(res.status).toBe(403);
      expect(res.body.code).toBe("not_accepted");
    }
    expect((await answer(ok, 1, 0)).status).toBe(200);
  });
});

describe("playing", () => {
  it("never sends the correct answer before the reveal", async () => {
    const [pid] = await seat("amina", "sara");
    await startQuiz();
    const res = await state(pid);
    expect(res.body.phase).toBe("question");
    expect(res.body.question.options).toHaveLength(4);
    expect(res.body.reveal).toBeNull();
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/correct|answer"/i);
    expect(JSON.stringify((await host()).body)).not.toMatch(/correctIndex/);

    at(5000 + 41_000);
    await host();
    expect((await state(pid)).body.reveal.correctIndex).toBe(answerOf(1));
  });

  it("lets a player change their answer until the deadline: the latest one and its time count", async () => {
    const [amina] = await seat("amina", "sara");
    const { deadline } = await startQuiz();
    const wrong = (answerOf(1) + 1) % 4;
    at(6000);
    expect((await answer(amina, 1, wrong)).body.ok).toBe(true);
    expect((await state(amina)).body.me).toMatchObject({ answeredThisQuestion: true, choice: wrong });
    at(8000);
    expect((await answer(amina, 1, answerOf(1))).status).toBe(200);
    at(9000);
    expect((await answer(amina, 1, answerOf(1))).status).toBe(200); // the same answer again keeps the 8 s time
    expect((await state(amina)).body.me).toMatchObject({ answeredThisQuestion: true, choice: answerOf(1) });
    expect((await host()).body).toMatchObject({ phase: "question", answeredCount: 1 });

    vi.setSystemTime(deadline + 501);
    expect((await answer(amina, 1, wrong)).body.code).toBe("too_late");

    vi.setSystemTime(deadline + 1000);
    expect((await host()).body.phase).toBe("reveal");
    const after = (await state(amina)).body;
    // 3 s after the start: round(500 + 500 × (1 − 3/40)) = 963
    expect(after.me.last).toEqual({ q: 1, choice: answerOf(1), correct: true, points: 963 });
    expect(after.reveal.counts.reduce((a, b) => a + b)).toBe(1);
  });

  it("refuses answers after deadline + 500 ms, the wrong question, or a bad choice", async () => {
    const [pid] = await seat("amina");
    const { deadline } = await startQuiz();
    expect((await answer(pid, 1, 7)).body.code).toBe("bad_choice");
    expect((await answer(pid, 2, 0)).body.code).toBe("too_late");
    vi.setSystemTime(deadline + 501);
    const late = await answer(pid, 1, 0);
    expect(late.status).toBe(409);
    expect(late.body.code).toBe("too_late");
  });

  it("accepts an answer within the 500 ms grace", async () => {
    const [pid] = await seat("amina", "sara"); // sara doesn't answer, so the question runs to the end
    const { deadline } = await startQuiz();
    vi.setSystemTime(deadline + 400);
    expect((await answer(pid, 1, answerOf(1))).status).toBe(200);
    vi.setSystemTime(deadline + 999);
    expect((await host()).body.phase).toBe("question");
    vi.setSystemTime(deadline + 1000);
    expect((await host()).body.phase).toBe("reveal");
    expect((await state(pid)).body.me.last).toMatchObject({ correct: true, points: 500 });
  });

  it("keeps a question open until the deadline even when everyone has answered", async () => {
    const [a, b] = await seat("amina", "sara");
    const { deadline } = await startQuiz();
    at(8000);
    await answer(a, 1, 0);
    await answer(b, 1, 1);
    expect((await host()).body).toMatchObject({ phase: "question", answeredCount: 2 });
    // The phones learn nothing about the answer before the reveal.
    expect(JSON.stringify((await state(a)).body)).not.toMatch(/correctIndex|"correct"|"points"/);
    vi.setSystemTime(deadline + 999);
    expect((await host()).body.phase).toBe("question");
    vi.setSystemTime(deadline + 1000);
    expect((await host()).body.phase).toBe("reveal");
  });

  it("the host can still end the timer early", async () => {
    const [a] = await seat("amina");
    await startQuiz();
    at(8000);
    await answer(a, 1, answerOf(1));
    expect((await action("next")).body.phase).toBe("reveal");
  });

  it("plays a whole quiz to the podium with the right scores", async () => {
    const [amina, sara, omar] = await seat("amina", "sara", "omar");
    await startQuiz();
    let t = 5000;
    for (let q = 1; q <= 10; q++) {
      const view = (await host()).body;
      expect(view).toMatchObject({ phase: "question", q });
      at(t + 1000);
      await answer(amina, q, answerOf(q)); // always right, after 1 s
      at(t + 2000);
      await answer(sara, q, q % 2 ? answerOf(q) : (answerOf(q) + 1) % 4); // right on odd questions
      // omar never answers: the question ends at the deadline (+ grace and settle time)
      t += 41_000;
      at(t);
      const reveal = (await host()).body;
      expect(reveal.phase).toBe("reveal");
      expect((await state(omar)).body.me.last).toEqual({ q, choice: null, correct: false, points: 0 });
      t += 6000;
      at(t);
      const next = (await host()).body;
      if (q < 10) {
        expect(next.phase).toBe("top3");
        await action("next");
        t = Date.now() - T0;
      } else {
        expect(next.phase).toBe("podium");
      }
    }
    const final = (await state(amina)).body;
    expect(final.top3).toEqual([
      { rank: 1, name: "amina", score: 10 * 988 },
      { rank: 2, name: "sara", score: 5 * 975 },
      { rank: 3, name: "omar", score: 0 },
    ]);
    expect(final.me).toMatchObject({ rank: 1, score: 9880 });
    expect((await state(sara)).body.me.rank).toBe(2);

    // The game's report is kept with no expiry.
    const podium = (await host()).body;
    expect(podium.reportId).toMatch(/^g[a-z0-9]+$/);
    const { reports } = (await call("GET", "host/reports", undefined, { auth: true })).body;
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      id: podium.reportId,
      quizId: "quiz1",
      questions: 10,
      players: 3,
      accuracy: 15 / 30,
      participation: 20 / 30,
      avgMs: 1500,
      winner: { name: "amina", score: 9880 },
    });
    const report = (await call("GET", `host/report?id=${podium.reportId}`, undefined, { auth: true })).body.report;
    expect(report.players.map((p) => [p.name, p.rank, p.score])).toEqual([
      ["amina", 1, 9880],
      ["sara", 2, 4875],
      ["omar", 3, 0],
    ]);
    expect(report.questions[1]).toMatchObject({ q: 2, correct: 1, incorrect: 1, noAnswer: 1, avgMs: 1500 });
    expect(report.questions[1].results[omar]).toEqual([null, null, 0]);
    expect(report.questions[1].results[amina]).toEqual([answerOf(2), 1000, 988]);
    expect(redis.ttl("quiz:reports")).toBe(-1);
    expect(redis.ttl("quiz:report_index")).toBe(-1);

    // New game: back to the lobby, players kept, scores reset.
    const fresh = (await action("new_game")).body;
    expect(fresh).toMatchObject({ phase: "lobby", q: 0 });
    expect(fresh.players.accepted.map((p) => p.score)).toEqual([0, 0, 0]);
    expect(redis.ttl("quiz:answers:1")).toBe(-2);

    // Remove all players.
    const empty = (await action("clear_players")).body;
    expect(empty.players).toEqual({ pending: [], accepted: [], rejected: [] });
    expect((await state(amina)).body.me).toBeNull();
    expect([...redis.data.keys()].sort()).toEqual(["quiz:active", "quiz:game", "quiz:report_index", "quiz:reports", "quiz:stats"]);
  });

  it("auto-advance moves on from the top 3 after 8 s", async () => {
    const [pid] = await seat("amina");
    await startQuiz();
    await action("auto_next", { value: true });
    await answer(pid, 1, 0);
    await action("next"); // end the timer
    expect((await host()).body.phase).toBe("reveal");
    at(5000 + 6000);
    expect((await host()).body).toMatchObject({ phase: "top3", phaseEndsAt: T0 + 19_000 });
    at(19_000);
    expect((await host()).body).toMatchObject({ phase: "question", q: 2 });
  });

  it("refuses actions in the wrong phase", async () => {
    await seat("amina");
    expect((await action("next")).body.code).toBe("wrong_phase");
    await startQuiz();
    expect((await action("start")).body.code).toBe("wrong_phase");
    expect((await action("dance")).body.code).toBe("unknown_action");
  });

  it("start needs an accepted player", async () => {
    await host();
    const res = await action("start");
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("no_players");
  });
});

describe("quiz library", () => {
  const draft = (over = {}) => ({
    title: "Week 3: Loops",
    seconds: 20,
    questions: [
      { section: "Loops", question: "How many times?", code: "for i in range(3):\n    print(i)", options: ["2", "3", "4", "0"], answer: 1 },
      { question: "1 + 1?", options: ["1", "2", "3", "4"], answer: 1 },
    ],
    ...over,
  });
  const put = (body) => call("PUT", "host/quiz", body, { auth: true });
  const get = (id) => call("GET", `host/quiz?id=${id}`, undefined, { auth: true });
  const del = (id) => call("DELETE", `host/quiz?id=${id}`, undefined, { auth: true });
  const upload = (body) => call("POST", "host/questions", body, { auth: true });

  it("creates, reads, updates and deletes a quiz", async () => {
    await host();
    const created = await put(draft());
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({ ok: true, id: "week_3_loops" });
    expect(created.body.quizzes.at(-1)).toEqual({ id: "week_3_loops", title: "Week 3: Loops", count: 2, seconds: 20, builtIn: false });

    // A new quiz is selected in the lobby.
    expect((await host()).body).toMatchObject({ quizId: "week_3_loops", quizTitle: "Week 3: Loops", total: 2, seconds: 20 });

    const read = (await get("week_3_loops")).body.quiz;
    expect(read).toMatchObject({ id: "week_3_loops", title: "Week 3: Loops", seconds: 20, builtIn: false });
    expect(read.questions[0]).toMatchObject({ id: "draft_1", answer: 1, code: "for i in range(3):\n    print(i)" });

    const updated = await put({ ...draft({ title: "Week 3", seconds: 30 }), id: "week_3_loops", questions: [read.questions[0]] });
    expect(updated.status).toBe(200);
    expect((await host()).body).toMatchObject({ quizId: "week_3_loops", quizTitle: "Week 3", total: 1, seconds: 30 });

    const deleted = await del("week_3_loops");
    expect(deleted.body.quizzes.map((q) => q.id)).not.toContain("week_3_loops");
    expect((await host()).body.quizId).toBe("quiz1"); // falls back to the first quiz
    expect((await get("week_3_loops")).status).toBe(404);
  });

  it("gives new quizzes unique ids", async () => {
    await host();
    expect((await put(draft({ title: "Quiz 1" }))).body.id).toBe("quiz_1");
    expect((await put(draft({ title: "Quiz 1" }))).body.id).toBe("quiz_1_2");
    expect((await put(draft({ title: "quiz1" }))).body.id).toBe("quiz1_2"); // quiz1 is built in
    expect((await put(draft({ title: "Révision générale" }))).body.id).toBe("revision_generale");
  });

  it("keeps the library when the game data expires or is cleared", async () => {
    await host();
    await put(draft());
    expect(redis.ttl("quiz:library")).toBe(-1);
    expect(redis.ttl("quiz:catalog")).toBe(-1);
    await action("clear_players");
    redis.data.delete("quiz:game");
    const view = (await host()).body;
    expect(view.quizzes.map((q) => q.id)).toContain("week_3_loops");
  });

  it("returns every problem for an invalid quiz", async () => {
    await host();
    const res = await put({ title: "", seconds: 5, questions: [{ question: "?", options: ["a", "b", "", "d"] }] });
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ ok: false, code: "invalid_quiz" });
    expect(res.body.errors).toEqual([
      "Seconds per question must be a whole number from 10 to 120.",
      "The title must be 1 to 100 characters.",
      "Question 1: option C must be text of 1 to 80 characters.",
      "Question 1: mark the correct answer.",
    ]);
  });

  it("protects the built-in quizzes", async () => {
    await host();
    const read = await get("quiz1");
    expect(read.body.quiz).toMatchObject({ id: "quiz1", builtIn: true });
    expect(read.body.quiz.questions).toHaveLength(10);
    expect((await put({ ...draft(), id: "quiz1" })).body.code).toBe("built_in");
    expect((await del("quiz1")).body.code).toBe("built_in");
    expect((await put({ ...draft(), id: "nope" })).body.code).toBe("unknown_quiz");
    expect((await del("nope")).status).toBe(404);
  });

  it("limits the library to 50 quizzes", async () => {
    await host();
    for (let i = 0; i < 50; i++) expect((await put(draft({ title: `Quiz ${i}` }))).status).toBe(200);
    const full = await put(draft({ title: "One more" }));
    expect(full.status).toBe(409);
    expect(full.body.code).toBe("library_full");
  });

  it("a game plays the quiz as it was when it started", async () => {
    const [pid] = await seat("amina", "sara");
    const id = (await put(draft())).body.id;
    expect((await action("start")).body.total).toBe(2);
    at(5000);
    expect((await host()).body.question.text).toBe("How many times?");

    // Editing or deleting the quiz during the game changes nothing in the game.
    await put({ ...draft({ title: "Changed" }), id, questions: [{ question: "New?", options: ["a", "b", "c", "d"], answer: 0 }] });
    await answer(pid, 1, 1);
    await del(id);
    await action("next");
    const reveal = (await state(pid)).body;
    expect(reveal).toMatchObject({ phase: "reveal", quizTitle: "Week 3: Loops", total: 2 });
    expect(reveal.me.last).toMatchObject({ correct: true });
    await action("next");
    expect((await action("next")).body).toMatchObject({ phase: "question", q: 2 });
    expect((await state(pid)).body.question.text).toBe("1 + 1?");

    // Back in the lobby, the deleted quiz is gone and the first quiz is selected.
    expect((await action("new_game")).body).toMatchObject({ phase: "lobby", quizId: "quiz1" });
  });

  describe("import", () => {
    const file = {
      seconds_per_question: 20,
      quizzes: {
        week3: { title: "Week 3", questions: [{ question: "1 + 1?", options: ["1", "2", "3", "4"], answer: 1 }] },
        quiz1: { title: "My quiz 1", questions: [{ question: "2 + 2?", options: ["4", "3", "2", "1"], answer: 0 }] },
      },
    };

    it("adds the file's quizzes to the library and selects the first", async () => {
      await host();
      const res = await upload(file);
      expect(res.status).toBe(200);
      expect(res.body.imported).toEqual([
        { id: "week3", title: "Week 3", count: 1, replaced: false, renamedFrom: null },
        { id: "quiz1_copy", title: "My quiz 1", count: 1, replaced: false, renamedFrom: "quiz1" },
      ]);
      expect(res.body.quizzes.map((q) => q.id)).toEqual(["quiz1", "quiz2_no_imports", "quiz2_with_imports", "week3", "quiz1_copy"]);
      expect((await host()).body).toMatchObject({ quizId: "week3", seconds: 20, total: 1 });

      // Importing again replaces the same quizzes.
      const again = await upload(file);
      expect(again.body.imported.map((q) => q.replaced)).toEqual([true, true]);
      expect(again.body.quizzes).toHaveLength(5);
    });

    it("returns 422 with every error for an invalid file", async () => {
      await host();
      const res = await upload({ quizzes: { week3: { title: "", questions: [{ question: "?", options: [], answer: 9 }] } } });
      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({ ok: false, code: "invalid_questions" });
      expect(res.body.errors).toEqual([
        'Quiz "week3": "title" must be 1 to 100 characters.',
        'Quiz "week3", question 1: "options" must be a list of exactly 4 answers.',
        'Quiz "week3", question 1: "answer" must be 0, 1, 2, or 3.',
      ]);
      expect((await host()).body.quizzes).toHaveLength(3);
    });

    it("works during a game without changing it", async () => {
      await seat("amina");
      await startQuiz();
      expect((await upload(file)).status).toBe(200);
      expect((await host()).body).toMatchObject({ phase: "question", quizId: "quiz1", total: 10 });
    });

    it("refuses files over 500 KB", async () => {
      await host();
      const big = JSON.stringify({ ...file, padding: "x".repeat(520_000) });
      expect((await upload(big)).body.code).toBe("too_large");
    });
  });
});

describe("statistics", () => {
  const stats = (sv = -1) => call("GET", `host/state?sv=${sv}`, undefined, { auth: true });

  it("records each question at the reveal, for the dashboard only", async () => {
    const [amina, sara, omar] = await seat("amina", "sara", "omar");
    const started = (await stats()).body;
    expect(started.stats).toBeNull();
    await startQuiz();
    const first = (await stats()).body;
    expect(first.stats).toMatchObject({ quizId: "quiz1", total: 10, seconds: 40, startedAt: T0, questions: [] });

    at(7000);
    await answer(amina, 1, answerOf(1));
    at(9000);
    await answer(sara, 1, (answerOf(1) + 1) % 4);
    const before = await stats(first.statsVersion);
    expect(before.body.stats).toBeUndefined(); // unchanged since the dashboard's version

    await action("next");
    const reveal = (await stats(first.statsVersion)).body;
    expect(reveal.statsVersion).toBe(first.statsVersion + 1);
    const q1 = reveal.stats.questions[0];
    expect(q1).toMatchObject({ q: 1, correctIndex: answerOf(1), correct: 1, incorrect: 1, noAnswer: 1, avgMs: 3000 });
    expect(q1.counts.reduce((a, b) => a + b, 0)).toBe(2);
    expect(q1.results).toEqual({
      [amina]: [answerOf(1), 2000, 975],
      [sara]: [(answerOf(1) + 1) % 4, 4000, 0],
      [omar]: [null, null, 0],
    });
    // Players never get the statistics.
    expect(JSON.stringify((await state(amina)).body)).not.toContain("results");
  });

  it("late joiners have no result for the questions they couldn't answer", async () => {
    const [amina] = await seat("amina", "sara");
    await startQuiz();
    const late = (await join("late")).body.pid;
    await action("accept_all");
    await answer(amina, 1, answerOf(1));
    await action("next");
    const q1 = (await stats()).body.stats.questions[0];
    expect(Object.keys(q1.results)).not.toContain(late);
    expect(q1.noAnswer).toBe(1);
  });

  it("a new game starts new statistics", async () => {
    await seat("amina");
    await startQuiz();
    await action("next");
    await action("new_game");
    at(60_000);
    await action("start");
    const view = (await stats()).body;
    expect(view.stats).toMatchObject({ startedAt: T0 + 60_000, questions: [] });
    expect(view.reportId).toBeNull();
  });

  it("deletes a report", async () => {
    const [amina] = await seat("amina");
    await action("select_quiz", { quizId: "quiz1" });
    // A one-question quiz from the library makes a short game.
    const id = (
      await call(
        "PUT",
        "host/quiz",
        { title: "Short", seconds: 10, questions: [{ question: "1 + 1?", options: ["1", "2", "3", "4"], answer: 1 }] },
        { auth: true },
      )
    ).body.id;
    expect((await host()).body.quizId).toBe(id);
    await action("start");
    at(5000);
    await host();
    await answer(amina, 1, 1);
    await action("next");
    await action("next");
    const reportId = (await host()).body.reportId;
    expect(reportId).toBeTruthy();
    expect((await call("DELETE", `host/report?id=${reportId}`, undefined, { auth: true })).body).toEqual(
      expect.objectContaining({ ok: true, reports: [] }),
    );
    expect((await call("GET", `host/report?id=${reportId}`, undefined, { auth: true })).status).toBe(404);
    expect((await call("DELETE", `host/report?id=${reportId}`, undefined, { auth: true })).status).toBe(404);
  });
});

describe("Redis commands", () => {
  it("a player poll uses one command", async () => {
    const [pid] = await seat("amina");
    await startQuiz();
    redis.resetCount();
    await state(pid);
    expect(redis.log).toEqual(["mget"]);
  });

  it("an answer uses three commands, and the same answer again only one", async () => {
    const [pid] = await seat("amina", "sara");
    await startQuiz();
    redis.resetCount();
    await answer(pid, 1, 0);
    expect(redis.log).toEqual(["mget", "hset", "set"]);
    redis.resetCount();
    await answer(pid, 1, 0);
    expect(redis.log).toEqual(["mget"]);
    redis.resetCount();
    await answer(pid, 1, 2);
    expect(redis.log).toEqual(["mget", "hset", "set"]);
  });

  it("a dashboard poll uses at most four commands when nothing changes", async () => {
    await seat("amina", "sara");
    await startQuiz();
    redis.resetCount();
    await host();
    expect(redis.log).toEqual(["mget", "smembers", "mget", "hkeys"]);

    // The statistics are read only when the dashboard's version is out of date.
    const { statsVersion } = (await host()).body;
    redis.resetCount();
    await call("GET", `host/state?sv=${statsVersion}`, undefined, { auth: true });
    expect(redis.log).toEqual(["mget", "smembers", "mget", "hkeys"]);
    redis.resetCount();
    await call("GET", `host/state?sv=${statsVersion - 1}`, undefined, { auth: true });
    expect(redis.log).toEqual(["mget", "smembers", "mget", "hkeys", "get"]);
  });

  it("keys expire after 24 hours", async () => {
    const [pid] = await seat("amina");
    await startQuiz();
    await answer(pid, 1, 0);
    await action("next"); // the reveal sets the expiry of the answers
    await host();
    for (const key of ["quiz:active", "quiz:game", "quiz:stats", `quiz:player:${pid}`, "quiz:players", "quiz:names", "quiz:answers:1", `quiz:answered:${pid}`]) {
      expect(redis.ttl(key), key).toBe(86_400);
    }
  });
});

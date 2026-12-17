// API tests against a running server (TESTING.md, section 2).
//
//   QUIZ_KEY_PREFIX=quiz_test vercel dev     (or: npm run dev:local)
//   npm run test:api                         (API_URL=… to test another address)
//
// They sign in with ADMIN_EMAIL and ADMIN_PASSWORD (read from .env.local if present;
// npm run dev:local uses admin@example.com and "dev"). To protect real game
// data, they refuse to run on the default "quiz" prefix when a game is in progress.
import { afterAll, beforeAll, describe, expect, it } from "vitest";

try {
  process.loadEnvFile(".env.local");
} catch {
  // use the environment as is
}

const BASE = (process.env.API_URL || "http://localhost:3000").replace(/\/$/, "");
const EMAIL = process.env.ADMIN_EMAIL || "admin@example.com";
const PASSWORD = process.env.ADMIN_PASSWORD || "dev";
const SECONDS = 10;
let token = "";

async function call(method, path, body, { auth = false, headers = {} } = {}) {
  const init = { method, headers: { ...headers } };
  if (auth) init.headers.authorization = `Bearer ${token}`;
  if (body !== undefined) {
    init.body = typeof body === "string" ? body : JSON.stringify(body);
    init.headers["content-type"] = "application/json";
  }
  const res = await fetch(`${BASE}/api/${path}`, init);
  return { status: res.status, body: await res.json() };
}
const host = () => call("GET", "host/state", undefined, { auth: true });
const action = (name, params = {}) => call("POST", "host/action", { action: name, ...params }, { auth: true });
const upload = (file) => call("POST", "host/questions", file, { auth: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function until(check, timeoutMs = 20_000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const view = (await host()).body;
    if (check(view)) return view;
    if (Date.now() > end) throw new Error(`Timed out in phase ${view.phase}`);
    await sleep(250);
  }
}

const testBank = {
  seconds_per_question: SECONDS,
  quizzes: {
    api_test: {
      title: "API test",
      questions: [
        { question: "1 + 1?", options: ["1", "2", "3", "4"], answer: 1 },
        { question: "2 + 2?", options: ["4", "3", "2", "1"], answer: 0 },
      ],
    },
  },
};

describe("API against a running server", () => {
  let alice;
  let bob;

  beforeAll(async () => {
    const health = await call("GET", "health");
    if (!health.body.ok) throw new Error(`${BASE}/api/health is not ok: ${JSON.stringify(health.body)}`);
    const session = await call("POST", "auth/login", { email: EMAIL, password: PASSWORD });
    if (session.status !== 200) throw new Error(`Sign-in failed (${session.body.code}). Set ADMIN_EMAIL and ADMIN_PASSWORD.`);
    token = session.body.token;
    const view = await host();
    const busy = view.body.phase !== "lobby" || Object.values(view.body.players).some((list) => list.length > 0);
    if (health.body.prefix === "quiz" && busy) {
      throw new Error("A game is in progress on the default prefix. Start the server with QUIZ_KEY_PREFIX=quiz_test.");
    }
    await action("clear_players");
    expect((await upload(testBank)).status).toBe(200);
  });

  afterAll(async () => {
    await action("clear_players");
    await call("DELETE", "host/quiz?id=api_test", undefined, { auth: true });
  });

  it("health reports Redis", async () => {
    const res = await call("GET", "health");
    expect(res.body).toMatchObject({ ok: true, redis: true });
    expect(typeof res.body.serverNow).toBe("number");
  });

  it("signing in needs the right email and password", async () => {
    const wrong = await call("POST", "auth/login", { email: EMAIL, password: `${PASSWORD}-wrong` });
    expect(wrong.status).toBe(401);
    expect(wrong.body.code).toBe("wrong_login");
  });

  it("admin endpoints return 401 without a session", async () => {
    expect((await call("GET", "host/state")).status).toBe(401);
    expect((await call("GET", "host/reports")).status).toBe(401);
    expect((await call("POST", "host/action", { action: "start" })).status).toBe(401);
    expect((await call("POST", "host/questions", testBank)).status).toBe(401);
    expect((await call("GET", "host/quiz?id=quiz1")).status).toBe(401);
    expect((await call("DELETE", "host/quiz?id=api_test")).status).toBe(401);
  });

  it("joins, waits for approval, and gets accepted", async () => {
    alice = (await call("POST", "join", { name: "Alice" })).body;
    bob = (await call("POST", "join", { name: "Bob" })).body;
    expect(alice.status).toBe("pending");
    expect((await call("POST", "join", { name: "ALICE" })).body.code).toBe("name_taken");
    expect((await call("POST", "answer", { pid: alice.pid, q: 1, choice: 0 })).body.code).toBe("not_accepted");
    await action("accept_all");
    expect((await call("GET", `state?pid=${alice.pid}`)).body.me.status).toBe("accepted");
  });

  it("refuses an invalid upload with the error list", async () => {
    const res = await upload({ quizzes: { bad: { title: "", questions: [] } } });
    expect(res.status).toBe(422);
    expect(res.body.errors.length).toBeGreaterThan(0);
  });

  it("never sends the correct answer during a question", async () => {
    await action("select_quiz", { quizId: "api_test" });
    expect((await action("start")).body.phase).toBe("get_ready");
    await until((v) => v.phase === "question");
    const res = await call("GET", `state?pid=${alice.pid}`);
    expect(res.body.phase).toBe("question");
    expect(res.body.reveal).toBeNull();
    expect(JSON.stringify(res.body)).not.toMatch(/correct|answer"/i);
  });

  it("imports during a game don't change the game", async () => {
    const changed = { ...testBank, quizzes: { api_test: { ...testBank.quizzes.api_test, title: "Changed" } } };
    expect((await upload(changed)).status).toBe(200);
    expect((await host()).body).toMatchObject({ phase: "question", quizTitle: "API test" });
    expect((await upload(testBank)).status).toBe(200);
  });

  it("lets a player change their answer before the deadline", async () => {
    expect((await call("POST", "answer", { pid: alice.pid, q: 1, choice: 2 })).status).toBe(200);
    expect((await call("GET", `state?pid=${alice.pid}`)).body.me).toMatchObject({ answeredThisQuestion: true, choice: 2 });
    expect((await call("POST", "answer", { pid: alice.pid, q: 1, choice: 1 })).status).toBe(200);
    const res = (await call("GET", `state?pid=${alice.pid}`)).body;
    expect(res).toMatchObject({ phase: "question", me: { answeredThisQuestion: true, choice: 1 } });
    expect(JSON.stringify(res)).not.toMatch(/correctIndex|"correct"/);
  });

  it("refuses an answer after deadline + 500 ms", async () => {
    const view = (await host()).body;
    const wait = view.deadline + 700 - view.serverNow;
    await sleep(Math.max(0, wait));
    const late = await call("POST", "answer", { pid: bob.pid, q: 1, choice: 1 });
    expect(late.status).toBe(409);
    expect(late.body.code).toBe("too_late");
  }, 20_000);

  it("reveals the answer and scores it", async () => {
    await until((v) => v.phase === "reveal");
    const res = (await call("GET", `state?pid=${alice.pid}`)).body;
    expect(res.reveal.correctIndex).toBe(1);
    expect(res.me.last).toMatchObject({ q: 1, choice: 1, correct: true });
    expect((await call("GET", `state?pid=${bob.pid}`)).body.me.last).toMatchObject({ choice: null, points: 0 });
  });

  it("records the question in the statistics, for the dashboard only", async () => {
    const view = (await call("GET", "host/state?sv=-1", undefined, { auth: true })).body;
    const q1 = view.stats.questions[0];
    expect(q1).toMatchObject({ q: 1, correctIndex: 1, correct: 1, noAnswer: 1 });
    expect(q1.results[alice.pid][0]).toBe(1);
    expect(JSON.stringify((await call("GET", `state?pid=${alice.pid}`)).body)).not.toContain("results");
  });

  it("keeps a report when the game ends", async () => {
    await action("next"); // reveal → top 3
    await action("next"); // question 2
    await until((v) => v.phase === "question");
    await action("next"); // end the timer
    await until((v) => v.phase === "reveal");
    await action("next"); // → podium
    const view = await until((v) => v.phase === "podium");
    expect(view.reportId).toBeTruthy();
    const { report } = (await call("GET", `host/report?id=${view.reportId}`, undefined, { auth: true })).body;
    expect(report).toMatchObject({ quizId: "api_test", questions: [{ q: 1 }, { q: 2 }] });
    expect(report.players.map((p) => p.name)).toEqual(["Alice", "Bob"]);
    expect((await call("DELETE", `host/report?id=${view.reportId}`, undefined, { auth: true })).status).toBe(200);
  }, 30_000);
});

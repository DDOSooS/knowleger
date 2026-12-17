#!/usr/bin/env node
// Load simulation (TESTING.md, section 3): plays a full game against a deployment.
//
//   node tests/simulate.js --url https://<preview-or-prod> --players 40 --quiz quiz1 --seconds 10
//
// Options: --email and --password (or ADMIN_EMAIL and ADMIN_PASSWORD, also read from
// .env.local), --force to run even if a game seems to be in progress, --keep to leave
// the players, the quiz copy and the game report afterwards.
//
// It imports a copy of the quiz with a shorter timer, joins and accepts the players,
// starts the quiz, and plays it: every player polls each second and answers at a
// random time (right about 60% of the time), and about a third change their answer
// once; a virtual admin polls each second and clicks Next on the top 3. Then it checks the results against its own answer log.
// It finishes by removing the players and deleting its copy of the quiz.

import { readFileSync, readdirSync } from "node:fs";
import { parseArgs } from "node:util";

try {
  process.loadEnvFile(".env.local");
} catch {
  // fine
}

const { values: args } = parseArgs({
  options: {
    url: { type: "string" },
    players: { type: "string", default: "40" },
    quiz: { type: "string", default: "quiz1" },
    seconds: { type: "string", default: "10" },
    email: { type: "string" },
    password: { type: "string" },
    force: { type: "boolean", default: false },
    keep: { type: "boolean", default: false },
  },
});

if (!args.url) {
  console.error("Usage: node tests/simulate.js --url https://<deployment> [--players 40] [--quiz quiz1] [--seconds 10]");
  process.exit(2);
}
const BASE = args.url.replace(/\/$/, "");
const PLAYERS = Number(args.players);
const SECONDS = Number(args.seconds);
const EMAIL = args.email || process.env.ADMIN_EMAIL;
const PASSWORD = args.password || process.env.ADMIN_PASSWORD;
if (!EMAIL || !PASSWORD) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD, or pass --email and --password.");
  process.exit(2);
}
let token = "";

// ------------------------------------------------------------------ the quiz, with answers

const dir = new URL("../questions/", import.meta.url);
let quiz = null;
for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
  const bank = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
  if (bank.quizzes?.[args.quiz]) quiz = bank.quizzes[args.quiz];
}
if (!quiz) {
  console.error(`Quiz "${args.quiz}" not found in questions/.`);
  process.exit(2);
}
const QUIZ_ID = `sim_${args.quiz}`;

// ------------------------------------------------------------------ requests and metrics

const stats = { requests: 0, latencies: [], errors: [], tooLate: 0 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(method, path, body, { auth = false, headers = {}, expect = [] } = {}) {
  const init = { method, headers: { ...headers } };
  if (auth) init.headers.authorization = `Bearer ${token}`;
  if (body !== undefined) {
    init.body = typeof body === "string" ? body : JSON.stringify(body);
    init.headers["content-type"] = "application/json";
  }
  const started = performance.now();
  stats.requests += 1;
  try {
    const res = await fetch(`${BASE}/api/${path}`, init);
    const data = await res.json();
    stats.latencies.push(performance.now() - started);
    if (!res.ok) {
      if (data.code === "too_late") stats.tooLate += 1;
      else if (!expect.includes(data.code)) stats.errors.push(`${method} ${path.split("?")[0]}: ${res.status} ${data.code}`);
    }
    return { ok: res.ok, status: res.status, body: data };
  } catch (err) {
    stats.errors.push(`${method} ${path.split("?")[0]}: ${err.message}`);
    return { ok: false, status: 0, body: {} };
  }
}

const host = () => call("GET", "host/state", undefined, { auth: true, expect: ["busy"] });
const action = (name, params = {}) => call("POST", "host/action", { action: name, ...params }, { auth: true });

// ------------------------------------------------------------------ setup

const health = await call("GET", "health");
if (!health.body.ok) {
  console.error(`${BASE}/api/health is not ok:`, health.body);
  process.exit(1);
}
const session = await call("POST", "auth/login", { email: EMAIL, password: PASSWORD }, { expect: ["wrong_login", "too_many_attempts", "not_configured"] });
if (session.status !== 200) {
  console.error(`Sign-in failed: ${session.body.error}`);
  process.exit(1);
}
token = session.body.token;
const first = await host();
const inUse = first.body.phase !== "lobby" || Object.values(first.body.players ?? {}).some((list) => list.length > 0);
if (inUse && !args.force) {
  console.error("A game seems to be in progress (players joined or not in the lobby). Use --force to clear it.");
  process.exit(1);
}

console.log(`Simulating ${PLAYERS} players on ${BASE}: ${quiz.title}, ${quiz.questions.length} questions, ${SECONDS} s each.`);
await action("clear_players");
const file = { seconds_per_question: SECONDS, quizzes: { [QUIZ_ID]: quiz } };
const uploaded = await call("POST", "host/questions", file, { auth: true });
if (!uploaded.ok) {
  console.error("Import failed:", uploaded.body);
  process.exit(1);
}
await action("select_quiz", { quizId: QUIZ_ID });

const players = [];
await Promise.all(
  Array.from({ length: PLAYERS }, async (_, i) => {
    await sleep(i * 25);
    const name = `sim-${String(i + 1).padStart(2, "0")}`;
    const res = await call("POST", "join", { name });
    if (res.ok) players.push({ pid: res.body.pid, name, joinOrder: i, log: new Map(), seen: new Map(), final: null });
  }),
);
await action("accept_all");
console.log(`${players.length} players joined and accepted. Starting.`);
await action("start");

// ------------------------------------------------------------------ play

let finished = false;
let changes = 0;

async function playerLoop(p) {
  await sleep(Math.random() * 1000);
  while (!finished) {
    const res = await call("GET", `state?pid=${p.pid}`);
    const s = res.body;
    if (s.phase === "question" && !p.log.has(s.q) && !p.planned) {
      p.planned = s.q;
      const item = quiz.questions[s.q - 1];
      const right = Math.random() < 0.6;
      const wrongs = [0, 1, 2, 3].filter((c) => c !== item.answer);
      const choice = right ? item.answer : wrongs[Math.floor(Math.random() * 3)];
      // Answer at a random moment of the question; a few answer too late on purpose.
      const delay = Math.random() * (SECONDS * 1000 + 600) - (s.serverNow - s.startedAt);
      setTimeout(async () => {
        const r = await call("POST", "answer", { pid: p.pid, q: s.q, choice });
        p.log.set(s.q, { choice, correct: choice === item.answer, accepted: r.ok, at: r.body.serverNow, startedAt: s.startedAt });
        p.planned = null;
        // About a third of the players change their mind once, before the time is up.
        // The latest answer counts, with its own time.
        const left = s.startedAt + SECONDS * 1000 - (r.body.serverNow ?? Infinity);
        if (r.ok && left > 500 && Math.random() < 0.3) {
          await sleep(Math.random() * (left - 400));
          const other = [0, 1, 2, 3].filter((c) => c !== choice)[Math.floor(Math.random() * 3)];
          const r2 = await call("POST", "answer", { pid: p.pid, q: s.q, choice: other });
          if (r2.ok) {
            p.log.set(s.q, { choice: other, correct: other === item.answer, accepted: true, at: r2.body.serverNow, startedAt: s.startedAt });
            changes += 1;
          }
        }
      }, Math.max(0, delay));
    }
    if (s.phase === "reveal" && s.me?.last?.q === s.q) p.seen.set(s.q, s.me.last);
    if (s.phase === "podium") {
      p.final = s.me;
      return;
    }
    await sleep(1000);
  }
}

async function adminLoop() {
  const started = Date.now();
  let lastQ = 0;
  while (Date.now() - started < 30 * 60 * 1000) {
    const res = await host();
    const v = res.body;
    if (v.q !== lastQ && v.phase === "question") {
      lastQ = v.q;
      process.stdout.write(`  question ${v.q}/${v.total}\n`);
    }
    if (v.phase === "top3") await action("next");
    if (v.phase === "podium") return v;
    await sleep(1000);
  }
  throw new Error("The game did not finish in 30 minutes.");
}

const loops = players.map(playerLoop);
const finalView = await adminLoop();
await Promise.race([Promise.all(loops), sleep(5000)]);
finished = true;

// ------------------------------------------------------------------ check

const TOLERANCE = 10; // points per question: the server's answer time vs our estimate
const problems = [];
const expected = players.map((p) => {
  let score = 0;
  let timeUsed = 0;
  for (let q = 1; q <= quiz.questions.length; q++) {
    const a = p.log.get(q);
    if (a?.accepted) {
      const elapsed = Math.min(Math.max(a.at - a.startedAt, 0), SECONDS * 1000);
      const points = a.correct ? Math.round(500 + 500 * (1 - elapsed / (SECONDS * 1000))) : 0;
      score += points;
      timeUsed += elapsed;
      const seen = p.seen.get(q);
      if (seen && (seen.choice !== a.choice || seen.correct !== a.correct || Math.abs(seen.points - points) > TOLERANCE)) {
        problems.push(`${p.name}, question ${q}: server says ${JSON.stringify(seen)}, log says choice ${a.choice}, ${points} points`);
      }
    } else {
      timeUsed += SECONDS * 1000;
      const seen = p.seen.get(q);
      if (seen && seen.choice !== null) problems.push(`${p.name}, question ${q}: scored an answer that was refused`);
    }
  }
  if (!p.final) problems.push(`${p.name} never saw the podium`);
  else if (Math.abs(p.final.score - score) > TOLERANCE * quiz.questions.length) {
    problems.push(`${p.name}: final score ${p.final.score}, expected about ${score}`);
  }
  return { p, score, timeUsed };
});

// Ranking: higher score, then lower total time, then earlier join. Players whose
// expected scores are within the tolerance may swap places.
expected.sort((a, b) => b.score - a.score || a.timeUsed - b.timeUsed || a.p.joinOrder - b.p.joinOrder);
const actual = [...expected].filter((e) => e.p.final).sort((a, b) => a.p.final.rank - b.p.final.rank);
actual.forEach((e, i) => {
  const want = expected[i];
  if (want !== e && Math.abs(want.score - e.score) > TOLERANCE * quiz.questions.length) {
    problems.push(`Rank ${i + 1}: server has ${e.p.name} (${e.p.final.score}), log expects ${want.p.name} (${want.score})`);
  }
});

// ------------------------------------------------------------------ report

if (!args.keep) {
  const reportId = (await host()).body.reportId;
  await action("clear_players");
  await call("DELETE", `host/quiz?id=${QUIZ_ID}`, undefined, { auth: true });
  if (reportId) await call("DELETE", `host/report?id=${reportId}`, undefined, { auth: true });
}

const sorted = [...stats.latencies].sort((a, b) => a - b);
const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
console.log("\nResults");
console.log(`  Requests sent:   ${stats.requests}`);
console.log(`  Errors:          ${stats.errors.length}${stats.errors.length ? `\n    ${[...new Set(stats.errors)].slice(0, 10).join("\n    ")}` : ""}`);
console.log(`  too_late (ok):   ${stats.tooLate}`);
console.log(`  Answer changes:  ${changes}`);
console.log(`  p95 response:    ${Math.round(p95)} ms`);
console.log(`  Final top 3:     ${finalView.top3.map((r) => `${r.rank}. ${r.name} ${r.score}`).join(" · ")}`);
console.log(`  Ranking check:   ${problems.length === 0 ? "matches the answer log" : `${problems.length} problems`}`);
for (const line of problems.slice(0, 10)) console.log(`    ${line}`);

const pass = stats.errors.length === 0 && p95 < 400 && problems.length === 0;
console.log(`\n${pass ? "PASS" : "FAIL"}: 0 errors, p95 under 400 ms, ranking matches the log.`);
process.exit(pass ? 0 : 1);

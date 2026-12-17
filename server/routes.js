// URL routing, the admin password check, and JSON responses. See API.md.

import {
  ANSWER_GRACE_MS,
  LOGIN_MAX_FAILURES,
  MAX_BODY_BYTES,
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  MAX_REPORTS,
  MAX_UPLOAD_BYTES,
  keyPrefix,
} from "./config.js";
import {
  GameError,
  advance,
  applyAction,
  createGame,
  hostView,
  needsAdvance,
  newPlayer,
  playerView,
  publicState,
  selectQuiz,
} from "./game.js";
import * as store from "./store.js";
import { loadBuiltIn } from "./bundled.js";
import { MAX_LIBRARY_QUIZZES, catalogEntry, fullCatalog, newQuizId, uniqueId } from "./library.js";
import { adminConfig, checkLogin, createSession, verifySession } from "./auth.js";
import { addToIndex, buildReport, newStats, recordQuestion } from "./stats.js";
import { validateQuestions, validateQuiz } from "../shared/validateQuestions.js";

class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const ROUTES = {
  health: { GET: health },
  join: { POST: join },
  state: { GET: state },
  answer: { POST: answer },
  "auth/login": { POST: login },
  "host/state": { GET: hostState },
  "host/action": { POST: hostAction },
  "host/quiz": { GET: getQuiz, PUT: saveQuiz, DELETE: deleteQuiz },
  "host/questions": { POST: importQuestions },
  "host/reports": { GET: listReports },
  "host/report": { GET: getReport, DELETE: deleteReport },
};

export async function handle(request) {
  try {
    const url = new URL(request.url);
    // vercel.json rewrites /api/<path> to /api?route=<path>; fall back to the path.
    const route = (url.searchParams.get("route") ?? url.pathname.replace(/^\/api\/?/, "")).replace(/^\/+|\/+$/g, "");
    const methods = ROUTES[route];
    if (!methods) throw new HttpError(404, "not_found", "Not found.");
    const handler = methods[request.method];
    if (!handler) throw new HttpError(405, "method_not_allowed", "Method not allowed.");
    return await handler(request, url);
  } catch (err) {
    if (err instanceof HttpError) return fail(err.status, err.code, err.message, err.extra);
    if (err instanceof GameError) return fail(err.status, err.code, err.message);
    console.error(err);
    return fail(500, "server_error", "Something went wrong on the server. Try again.");
  }
}

// ------------------------------------------------------------------ responses

function json(status, body) {
  return new Response(JSON.stringify({ ...body, serverNow: Date.now() }), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function fail(status, code, message, extra = {}) {
  return json(status, { error: message, code, ...extra });
}

async function readJson(request, limit) {
  const tooLarge = () => new HttpError(413, "too_large", `The request is too large (limit ${Math.round(limit / 1024)} KB).`);
  if (Number(request.headers.get("content-length") || 0) > limit) throw tooLarge();
  const text = await request.text();
  if (new TextEncoder().encode(text).length > limit) throw tooLarge();
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "bad_json", "This is not valid JSON.");
  }
}

// ------------------------------------------------------------------ helpers

const PID = /^p[A-Za-z0-9]{11}$/;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

// Starts with a letter so Redis never parses it as a number.
function newPid() {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(11));
  return "p" + Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

function cleanName(value) {
  if (typeof value !== "string") return "";
  const name = value
    .normalize("NFC")
    .replace(/\p{C}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(name).slice(0, MAX_NAME_LENGTH).join("").trim();
}

function requireConfig() {
  const config = adminConfig();
  if (!config) throw new HttpError(503, "not_configured", "ADMIN_EMAIL and ADMIN_PASSWORD are not set on the server.");
  return config;
}

// Admin requests carry the session token from POST /api/auth/login.
function checkAdmin(request) {
  const config = requireConfig();
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const session = verifySession(config, token, Date.now());
  if (!session) throw new HttpError(401, "unauthorized", "Your session has ended. Sign in again.");
  return session;
}

// Vercel sets x-real-ip and x-forwarded-for to the client's address.
function clientAddress(request) {
  const raw = request.headers.get("x-real-ip") || (request.headers.get("x-forwarded-for") || "").split(",")[0];
  return raw.trim().replace(/[^0-9A-Fa-f:.]/g, "").slice(0, 64) || "unknown";
}

const EMPTY_GAME = {
  phase: "lobby",
  quizTitle: "",
  q: 0,
  total: 0,
  seconds: 40,
  startedAt: null,
  deadline: null,
  phaseEndsAt: null,
  question: null,
  reveal: null,
  top3: [],
  acceptedCount: 0,
};

function changedPlayers(before, after) {
  const old = new Map(before.map((p) => [p.pid, p]));
  return after.filter((p) => old.get(p.pid) !== p);
}

/**
 * Statistics follow the phase changes of tick(): a new record when a game starts,
 * one question at each reveal, and a report (kept with no expiry) when it ends.
 * Returns the game to save (with statsVersion and reportId), and what changed.
 */
async function trackStats(snap, next, now) {
  const from = snap.game.phase;
  const to = next.game.phase;
  let game = next.game;
  let stats = null;
  if (from === "lobby" && to === "get_ready") {
    stats = newStats(game, now);
    game = { ...game, reportId: null };
  } else if (from === "question" && to === "reveal" && snap.stats && snap.quiz) {
    stats = recordQuestion(snap.stats, snap.game, snap.quiz, next.players, snap.answers);
  }
  if (stats) game = { ...game, statsVersion: (game.statsVersion ?? 0) + 1 };

  const current = stats ?? snap.stats ?? null;
  let reports = null;
  if (to === "podium" && from !== "podium" && current?.questions?.length > 0) {
    const report = buildReport(current, game, next.players, now);
    const { index, removed } = addToIndex(await store.readReportIndex(), report, MAX_REPORTS);
    reports = { put: { [report.id]: report }, remove: removed, index };
    game = { ...game, reportId: report.id };
  }
  return { game, stats, reports, current };
}

// Under the lock: load everything, and create the game on the first request (or
// after it expired). `quiz` is the quiz with answers that tick() needs: the selected
// one in the lobby, otherwise the copy stored when the game started.
async function loadOrInit() {
  const snap = await store.loadHost({ full: true });
  const builtIn = loadBuiltIn();
  const catalog = fullCatalog(builtIn, snap.library);
  let game = snap.game;
  let fresh = false;
  if (game && game.phase !== "lobby" && !snap.active) game = null; // the quiz being played expired
  if (!game) {
    game = createGame(catalog[0]);
    fresh = true;
  } else if (game.phase === "lobby" && !catalog.some((q) => q.id === game.quizId)) {
    game = selectQuiz(game, catalog[0]); // the selected quiz was deleted
    fresh = true;
  }
  const quiz = game.phase === "lobby" ? (builtIn[game.quizId] ?? snap.libraryQuiz) : snap.active;
  return { ...snap, game, quiz, builtIn, catalog, fresh };
}

// ------------------------------------------------------------------ player endpoints

async function health() {
  try {
    const redis = await store.ping();
    return json(redis ? 200 : 503, { ok: redis, redis, prefix: keyPrefix() });
  } catch (err) {
    console.error(err);
    return json(503, { ok: false, redis: false, error: "Redis is not reachable. Check the Upstash integration." });
  }
}

async function join(request) {
  const body = await readJson(request, MAX_BODY_BYTES);
  const name = cleanName(body?.name);
  if (!name) throw new HttpError(400, "name_required", "Type a nickname.");

  const { game, count } = await store.readForJoin();
  if (count >= MAX_PLAYERS) throw new HttpError(403, "game_full", "The game is full.");

  const pid = newPid();
  if (!(await store.claimName(name, pid))) {
    throw new HttpError(409, "name_taken", "That nickname is taken. Try another one.");
  }
  const player = newPlayer({ pid, name, now: Date.now(), game });
  await store.addPlayer(player);
  return json(200, { pid, name, status: player.status });
}

async function state(_request, url) {
  const pid = url.searchParams.get("pid") || "";
  const { game, player, answered } = await store.readPlayerState(PID.test(pid) ? pid : null);
  const current = game ?? EMPTY_GAME;
  return json(200, { ...publicState(current), me: playerView(current, player, answered) });
}

async function answer(request) {
  const body = await readJson(request, MAX_BODY_BYTES);
  const { pid, q, choice } = body ?? {};
  if (!Number.isInteger(choice) || choice < 0 || choice > 3) {
    throw new HttpError(400, "bad_choice", "Pick one of the four answers.");
  }
  const notAccepted = new HttpError(403, "not_accepted", "The host hasn't let you in yet.");
  if (typeof pid !== "string" || !PID.test(pid)) throw notAccepted;

  const { game, player, answered } = await store.readForAnswer(pid);
  const now = Date.now();
  if (!player || player.status !== "accepted") throw notAccepted;
  if (!game || game.phase !== "question" || game.q !== q || now > game.deadline + ANSWER_GRACE_MS) {
    throw new HttpError(409, "too_late", "Too late! Time is up.");
  }
  if (player.fromQ > game.q) {
    throw new HttpError(409, "too_late", "You joined during this question. Wait for the next one.");
  }

  // Players can change their answer until the deadline: the latest one counts, and its
  // time sets the speed points. The same answer again keeps the earlier time.
  if (answered?.startedAt === game.startedAt && answered.choice === choice) return json(200, { ok: true });
  await store.saveAnswer(game.q, pid, { choice, at: now }, { startedAt: game.startedAt, choice });
  return json(200, { ok: true });
}

// ------------------------------------------------------------------ admin endpoints

// Runs tick() first: this request is what moves the game forward.
// ------------------------------------------------------------------ admin sign-in

async function login(request) {
  const config = requireConfig();
  const body = await readJson(request, MAX_BODY_BYTES);
  const address = clientAddress(request);
  if ((await store.readLoginFailures(address)) >= LOGIN_MAX_FAILURES) {
    throw new HttpError(429, "too_many_attempts", "Too many wrong attempts. Try again in 15 minutes.");
  }
  if (!checkLogin(config, body?.email, body?.password)) {
    await store.addLoginFailure(address);
    throw new HttpError(401, "wrong_login", "Wrong email or password.");
  }
  return json(200, { ok: true, ...createSession(config, Date.now()) });
}

// `sv` is the statistics version the dashboard already has: the statistics are
// sent again only when they changed (once per question).
async function hostState(request, url) {
  checkAdmin(request);
  const sv = url.searchParams.get("sv");
  let view = await store.loadHost({ statsVersion: sv === null || sv === "" ? null : Number(sv) });

  if (!view.game || needsAdvance(view.game, Date.now(), view)) {
    const result = await store.withLock(async () => {
      const now = Date.now();
      const snap = await loadOrInit();
      const next = advance(snap.game, now, snap);
      const tracked = await trackStats(snap, next, now);
      const changed = changedPlayers(snap.players, next.players);
      if (snap.fresh || tracked.game !== snap.game || changed.length > 0) {
        await store.save({ game: tracked.game, players: changed, stats: tracked.stats, reports: tracked.reports });
      }
      const answers = next.game.q === snap.game.q ? snap.answers : {};
      return { game: tracked.game, players: next.players, answers, library: snap.library, stats: tracked.current };
    });
    if (!result.busy) view = result.value;
    else if (!view.game) throw new HttpError(409, "busy", "The game is starting. Try again.");
  }

  return json(200, hostView(view.game, view.players, view.answers, fullCatalog(loadBuiltIn(), view.library), view.stats));
}

async function hostAction(request) {
  checkAdmin(request);
  const body = await readJson(request, MAX_BODY_BYTES);
  const { action, ...params } = body ?? {};
  if (typeof action !== "string") throw new HttpError(400, "unknown_action", "Missing action.");

  const result = await store.withLock(async () => {
    const snap = await loadOrInit();
    const next = applyAction(snap, action, params, Date.now());
    // Back in the lobby after a quiz was deleted during the game: select the first quiz.
    if (next.game.phase === "lobby" && !snap.catalog.some((q) => q.id === next.game.quizId)) {
      next.game = selectQuiz(next.game, snap.catalog[0]);
    }
    const now = Date.now();
    const tracked = await trackStats(snap, next, now);
    const removed = snap.players.filter((p) => next.removed.includes(p.pid));
    await store.save({
      game: tracked.game,
      players: changedPlayers(snap.players, next.players),
      removed,
      clearAnswers: next.clearAnswers,
      // The quiz is copied when the game starts, so editing the library can't change it.
      active: action === "start" ? snap.quiz : null,
      stats: tracked.stats,
      reports: tracked.reports,
    });
    const answers = next.clearAnswers || next.game.q !== snap.game.q ? {} : snap.answers;
    return hostView(tracked.game, next.players, answers, snap.catalog, tracked.current);
  });
  if (result.busy) throw new HttpError(409, "busy", "The game is updating. Try again.");
  return json(200, result.value);
}

// ------------------------------------------------------------------ reports

const REPORT_ID = /^g[a-z0-9]{1,20}$/;

async function listReports(request) {
  checkAdmin(request);
  return json(200, { reports: await store.readReportIndex() });
}

async function getReport(request, url) {
  checkAdmin(request);
  const id = url.searchParams.get("id") || "";
  const report = REPORT_ID.test(id) ? await store.readReport(id) : null;
  if (!report) throw new HttpError(404, "unknown_report", "That report doesn't exist.");
  return json(200, { report });
}

async function deleteReport(request, url) {
  checkAdmin(request);
  const id = url.searchParams.get("id") || "";
  const result = await store.withLock(async () => {
    const index = await store.readReportIndex();
    if (!index.some((r) => r.id === id)) throw new HttpError(404, "unknown_report", "That report doesn't exist.");
    const rest = index.filter((r) => r.id !== id);
    await store.removeReport(id, rest);
    return rest;
  });
  if (result.busy) throw new HttpError(409, "busy", "The game is updating. Try again.");
  return json(200, { ok: true, reports: result.value });
}

// ------------------------------------------------------------------ quiz library

const QUIZ_ID = /^[A-Za-z0-9_-]{1,64}$/;

// One quiz with its answers, for the editor or for export.
async function getQuiz(request, url) {
  checkAdmin(request);
  const id = url.searchParams.get("id") || "";
  const builtIn = loadBuiltIn();
  if (Object.hasOwn(builtIn, id)) return json(200, { quiz: { id, ...builtIn[id], builtIn: true } });
  const quiz = QUIZ_ID.test(id) ? await store.readLibraryQuiz(id) : null;
  if (!quiz) throw new HttpError(404, "unknown_quiz", "That quiz doesn't exist.");
  return json(200, { quiz: { id, ...quiz, builtIn: false } });
}

// Creates a quiz (no id) or replaces a library quiz (with its id).
async function saveQuiz(request) {
  checkAdmin(request);
  const body = await readJson(request, MAX_UPLOAD_BYTES);
  const result = validateQuiz(body);
  if (!result.ok) throw new HttpError(422, "invalid_quiz", "The quiz has errors.", { ok: false, errors: result.errors });
  const id = body.id ?? null;

  return changeLibrary((snap) => {
    if (id !== null) {
      if (Object.hasOwn(snap.builtIn, id)) {
        throw new GameError("built_in", "Built-in quizzes can't be changed. Duplicate it to make your own version.");
      }
      if (!snap.library.some((e) => e.id === id)) throw new GameError("unknown_quiz", "That quiz doesn't exist anymore.", 404);
      return { put: { [id]: result.quiz }, response: { id } };
    }
    if (snap.library.length >= MAX_LIBRARY_QUIZZES) throw libraryFull();
    const newId = newQuizId(result.quiz.title, new Set(snap.catalog.map((q) => q.id)));
    return { put: { [newId]: result.quiz }, select: newId, response: { id: newId } };
  });
}

async function deleteQuiz(request, url) {
  checkAdmin(request);
  const id = url.searchParams.get("id") || "";
  return changeLibrary((snap) => {
    if (Object.hasOwn(snap.builtIn, id)) throw new GameError("built_in", "Built-in quizzes can't be deleted.");
    if (!snap.library.some((e) => e.id === id)) throw new GameError("unknown_quiz", "That quiz doesn't exist anymore.", 404);
    return { remove: [id], response: { id } };
  });
}

// Adds the quizzes of a question file to the library. A quiz with the id of a
// library quiz replaces it; one with the id of a built-in quiz becomes "<id>_copy".
async function importQuestions(request) {
  checkAdmin(request);
  const file = await readJson(request, MAX_UPLOAD_BYTES);
  const result = validateQuestions(file);
  if (!result.ok) {
    throw new HttpError(422, "invalid_questions", "The file has errors.", { ok: false, errors: result.errors });
  }

  return changeLibrary((snap) => {
    const builtInIds = new Set(Object.keys(snap.builtIn));
    const existing = new Set(snap.library.map((e) => e.id));
    const put = {};
    const imported = [];
    for (const [fileId, quiz] of Object.entries(result.bank.quizzes)) {
      const id = builtInIds.has(fileId) ? uniqueId(`${fileId}_copy`, builtInIds) : fileId;
      put[id] = quiz;
      imported.push({
        id,
        title: quiz.title,
        count: quiz.questions.length,
        replaced: existing.has(id),
        renamedFrom: id === fileId ? null : fileId,
      });
    }
    if (new Set([...existing, ...Object.keys(put)]).size > MAX_LIBRARY_QUIZZES) throw libraryFull();
    return { put, select: imported[0].id, response: { imported } };
  });
}

function libraryFull() {
  return new GameError("library_full", `The library is full (${MAX_LIBRARY_QUIZZES} quizzes). Delete one first.`);
}

/**
 * Applies a library change under the lock. `plan(snap)` returns
 * { put: { <id>: quiz }, remove: [ids], select: id, response }.
 * In the lobby, the selected quiz follows the change (a new or imported quiz is
 * selected; a deleted one falls back to the first quiz). A game in progress is not
 * affected: it plays the copy stored when it started.
 */
async function changeLibrary(plan) {
  const result = await store.withLock(async () => {
    const snap = await loadOrInit();
    const change = plan(snap);
    const remove = change.remove ?? [];
    const put = change.put ?? {};

    const library = snap.library.filter((e) => !remove.includes(e.id));
    for (const [id, quiz] of Object.entries(put)) {
      const entry = catalogEntry(id, quiz);
      const i = library.findIndex((e) => e.id === id);
      if (i >= 0) library[i] = entry;
      else library.push(entry);
    }
    const catalog = fullCatalog(snap.builtIn, library);

    let game = snap.game;
    if (game.phase === "lobby") {
      const entry = catalog.find((q) => q.id === (change.select ?? game.quizId)) ?? catalog[0];
      const same = entry.id === game.quizId && entry.title === game.quizTitle && entry.count === game.total && entry.seconds === game.seconds;
      if (!same) game = selectQuiz(game, entry);
    }
    await store.save({ game, library: { put, remove, catalog: library } });
    return { ...change.response, quizzes: catalog };
  });
  if (result.busy) throw new HttpError(409, "busy", "The game is updating. Try again.");
  return json(200, { ok: true, ...result.value });
}

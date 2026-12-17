// Redis reads and writes. Key names live here and nowhere else.
// All keys start with the prefix (default "quiz"). Game keys expire after 24 hours;
// the quiz library (library, catalog) and the reports are kept until deleted.
// Values are JSON; @upstash/redis serializes and parses them automatically.

import { Redis } from "@upstash/redis";
import { KEY_TTL_SECONDS, LOCK_MS, LOGIN_WINDOW_SECONDS, keyPrefix } from "./config.js";
import { LIMITS } from "../shared/validateQuestions.js";

let client = null;

// Tests and the local dev server inject an in-memory client here.
export function setRedis(redis) {
  client = redis;
}

function redis() {
  if (!client) client = Redis.fromEnv();
  return client;
}

const p = () => keyPrefix();
export const keys = {
  library: () => `${p()}:library`,
  catalog: () => `${p()}:catalog`,
  active: () => `${p()}:active`,
  game: () => `${p()}:game`,
  player: (pid) => `${p()}:player:${pid}`,
  players: () => `${p()}:players`,
  names: () => `${p()}:names`,
  answers: (q) => `${p()}:answers:${q}`,
  answered: (pid) => `${p()}:answered:${pid}`,
  stats: () => `${p()}:stats`,
  reports: () => `${p()}:reports`,
  reportIndex: () => `${p()}:report_index`,
  loginFailures: (ip) => `${p()}:login_fail:${ip}`,
  lock: () => `${p()}:lock`,
};

const EX = { ex: KEY_TTL_SECONDS };

export async function ping() {
  return (await redis().ping()) === "PONG";
}

// ------------------------------------------------------------------ players (no lock)

// GET /api/state: one command.
export async function readPlayerState(pid) {
  if (!pid) {
    const [game] = await redis().mget(keys.game());
    return { game, player: null, answered: null };
  }
  const [game, player, answered] = await redis().mget(keys.game(), keys.player(pid), keys.answered(pid));
  return { game, player, answered };
}

// POST /api/answer: one MGET to read (with the player's current answer marker), then
// one pipelined request: HSET (a new answer replaces the earlier one) and the marker.
export async function readForAnswer(pid) {
  const [game, player, answered] = await redis().mget(keys.game(), keys.player(pid), keys.answered(pid));
  return { game, player, answered };
}

export async function saveAnswer(q, pid, answer, marker) {
  await redis()
    .pipeline()
    .hset(keys.answers(q), { [pid]: answer })
    .set(keys.answered(pid), marker, EX)
    .exec();
}

// POST /api/join
export async function readForJoin() {
  const [game, count] = await redis().pipeline().get(keys.game()).scard(keys.players()).exec();
  return { game, count };
}

// Nicknames are unique ignoring case: the first HSETNX wins.
export async function claimName(name, pid) {
  return (await redis().hsetnx(keys.names(), name.toLowerCase(), pid)) === 1;
}

export async function addPlayer(player) {
  await redis()
    .pipeline()
    .set(keys.player(player.pid), player, EX)
    .sadd(keys.players(), player.pid)
    .expire(keys.players(), KEY_TTL_SECONDS)
    .expire(keys.names(), KEY_TTL_SECONDS)
    .exec();
}

// ------------------------------------------------------------------ admin sign-in

export async function readLoginFailures(ip) {
  return Number((await redis().get(keys.loginFailures(ip))) ?? 0);
}

export async function addLoginFailure(ip) {
  await redis().pipeline().incr(keys.loginFailures(ip)).expire(keys.loginFailures(ip), LOGIN_WINDOW_SECONDS).exec();
}

// ------------------------------------------------------------------ admin

// Reports of finished games: the newest-first index, and one full report.
export async function readReportIndex() {
  return (await redis().get(keys.reportIndex())) ?? [];
}

export async function readReport(id) {
  return redis().hget(keys.reports(), id);
}

// Under the lock.
export async function removeReport(id, index) {
  await redis().multi().hdel(keys.reports(), id).set(keys.reportIndex(), index).exec();
}

// A quiz from the library, with answers (null if it isn't there).
export async function readLibraryQuiz(id) {
  return redis().hget(keys.library(), id);
}

/**
 * Everything the dashboard needs: the game, the library catalog, every player, and
 * the answers to the current question. `full` also loads the answer choices and the
 * quiz with answers, which tick() needs: the quiz being played (quiz:active), or in
 * the lobby the selected library quiz (`libraryQuiz`; built-in quizzes come from files).
 *
 * The game statistics (quiz:stats) are loaded with `full`, or when `statsVersion`
 * (the version the dashboard has) differs from the game's: about once per question.
 * `stats` is undefined when they weren't loaded.
 */
export async function loadHost({ full = false, statsVersion = null } = {}) {
  const [[game, catalog], pids] = await redis().pipeline().mget(keys.game(), keys.catalog()).smembers(keys.players()).exec();
  const library = catalog ?? []; // catalog entries of the library quizzes
  if (!game) return { game: null, library, players: [], answers: {}, active: null, libraryQuiz: null, stats: null };

  const wantAnswers = full ? game.q > 0 : game.phase === "question";
  const wantStats = full || (statsVersion !== null && statsVersion !== (game.statsVersion ?? 0));
  const pipe = redis().pipeline();
  if (pids.length > 0) pipe.mget(...pids.map(keys.player));
  if (wantAnswers) full ? pipe.hgetall(keys.answers(game.q)) : pipe.hkeys(keys.answers(game.q));
  if (full) game.phase === "lobby" ? pipe.hget(keys.library(), game.quizId) : pipe.get(keys.active());
  if (wantStats) pipe.get(keys.stats());
  const results = pipe.length() > 0 ? await pipe.exec() : [];

  const queue = [...results];
  const players = pids.length > 0 ? queue.shift().filter(Boolean) : [];
  let answers = {};
  if (wantAnswers) {
    const raw = queue.shift();
    answers = full ? (raw ?? {}) : Object.fromEntries(raw.map((pid) => [pid, true]));
  }
  const quiz = full ? (queue.shift() ?? null) : null;
  const stats = wantStats ? (queue.shift() ?? null) : undefined;
  return {
    game,
    library,
    players,
    answers,
    active: full && game.phase !== "lobby" ? quiz : null,
    libraryQuiz: full && game.phase === "lobby" ? quiz : null,
    stats,
  };
}

// Short lock around tick() and admin actions, so two overlapping requests can't
// apply the same change twice. Returns { busy: true } if someone else holds it.
const UNLOCK = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';

export async function withLock(fn) {
  const token = globalThis.crypto.randomUUID();
  const ok = await redis().set(keys.lock(), token, { nx: true, px: LOCK_MS });
  if (ok !== "OK") return { busy: true };
  try {
    return { busy: false, value: await fn() };
  } finally {
    await redis().eval(UNLOCK, [keys.lock()], [token]);
  }
}

/**
 * Writes the result of tick() or an admin action in one transaction, so a phone
 * never sees the new phase without its own result.
 *   players:      changed player records
 *   removed:      player records to delete
 *   clearAnswers: delete every answer hash (new game)
 *   active:       the quiz to play, with answers (stored when a game starts)
 *   library:      { put: { <id>: quiz }, remove: [ids], catalog: [...] } changes to the library
 *   stats:        the game statistics (at start and after each question)
 *   reports:      { put: { <id>: report }, remove: [ids], index: [...] } changes to the reports
 */
export async function save({ game, players = [], removed = [], clearAnswers = false, active = null, library = null, stats = null, reports = null }) {
  const tx = redis().multi();
  if (active) tx.set(keys.active(), active, EX);
  if (stats) tx.set(keys.stats(), stats, EX);
  if (reports) {
    if (reports.put && Object.keys(reports.put).length > 0) tx.hset(keys.reports(), reports.put);
    if (reports.remove?.length > 0) tx.hdel(keys.reports(), ...reports.remove);
    tx.set(keys.reportIndex(), reports.index);
  }
  if (library) {
    if (library.put && Object.keys(library.put).length > 0) tx.hset(keys.library(), library.put);
    if (library.remove?.length > 0) tx.hdel(keys.library(), ...library.remove);
    tx.set(keys.catalog(), library.catalog);
  }
  for (const player of players) tx.set(keys.player(player.pid), player, EX);
  if (removed.length > 0) {
    tx.del(...removed.flatMap((r) => [keys.player(r.pid), keys.answered(r.pid)]));
    tx.srem(keys.players(), ...removed.map((r) => r.pid));
    tx.hdel(keys.names(), ...removed.map((r) => r.name.toLowerCase()));
  }
  if (clearAnswers) {
    tx.del(...Array.from({ length: LIMITS.maxQuestions }, (_, i) => keys.answers(i + 1)));
  } else if (game.q > 0) {
    tx.expire(keys.answers(game.q), KEY_TTL_SECONDS);
  }
  tx.set(keys.game(), game, EX);
  tx.expire(keys.active(), KEY_TTL_SECONDS);
  tx.expire(keys.stats(), KEY_TTL_SECONDS);
  tx.expire(keys.players(), KEY_TTL_SECONDS);
  tx.expire(keys.names(), KEY_TTL_SECONDS);
  await tx.exec();
}

# Architecture

## Why the design changes on Vercel

Vercel Functions start and stop on demand, and several copies can run at the same time. They cannot keep the game in memory or run a timer in the background. So:

1. **All game state lives in Redis** (Upstash, from the Vercel Marketplace).
2. **Time is stored, not counted.** The server saves when a question started and when it ends. Every client computes the remaining time from those timestamps.
3. **Phase changes happen on request.** When the admin dashboard polls, the server checks the clock and moves the game forward (for example, from *question* to *reveal* once the 40 seconds are over). Only the admin's requests change the phase, so there are no race conditions between players. Admin commands that change the phase (`start`, `next`, `new_game`, `clear_players`) also go through `tick()`.

## Overview

```
Phones (players)                     Laptop (admin web app, stage projected)
  │ GET /api/state   every 1 s         │ GET /api/host/state   every 1 s  ← moves the game forward
  │ POST /api/join, /api/answer        │ POST /api/host/*      (accept, start, next, quizzes…)
  ▼                                    ▼
┌──────────────────────────────────────────────────────┐
│ Vercel                                               │
│  Static React app (index.html, /host)               │
│  One function: api/index.js → server/routes.js       │
└──────────────────────────┬───────────────────────────┘
                           │ REST (HTTPS)
                    ┌──────▼──────┐
                    │ Upstash     │
                    │ Redis       │
                    └─────────────┘
```

## Folder structure

```
live-quiz/
├── api/
│   └── index.js            The only function file: a fetch handler that calls server/routes.js
├── server/                 Back-end modules (outside api/ so Vercel builds one function)
│   ├── routes.js           URL routing, admin sign-in check, JSON responses
│   ├── auth.js             Admin sign-in: email and password check, signed session tokens
│   ├── game.js             Pure game logic: tick(), scoring, ranking, views (no I/O, unit-tested)
│   ├── stats.js            Pure: per-question statistics and the end-of-game report
│   ├── store.js            Redis reads and writes, key names, lock
│   ├── bundled.js          Loads and validates the built-in quizzes (questions/*.json)
│   ├── library.js          Quiz library helpers: catalog entries, quiz ids (pure)
│   └── config.js           Durations and limits
├── shared/
│   ├── validateQuestions.js  Used by the server, the quiz editor, and the import preview
│   ├── quizFile.js         A quiz in the file format (export) and the template file
│   └── kpis.js             Accuracy, participation, and answer time from question records
├── questions/
│   ├── quiz1.json
│   ├── quiz2_no_imports.json
│   └── quiz2_with_imports.json
├── src/                    React app
│   ├── main.jsx            Chooses PlayerApp or HostApp by path
│   ├── player/…            Phone screens
│   ├── host/…              Admin web app: sign-in, sidebar, pages/ (live overview, quizzes,
│   │                       reports, dev tools), stats/ (KPIs, matrix), stage/ (projector)
│   ├── components/…        Logo, Confetti, Countdown, CountdownRing, OptionButton, Leaderboard, Podium, QrCode
│   └── lib/api.js          fetch helpers, usePoll, useServerClock
├── scripts/                Development only, never deployed
│   ├── dev-server.js       `npm run dev:local`: Vite + the API on one port, no Vercel CLI needed
│   └── memory-redis.js     In-memory stand-in for Upstash (tests, and dev without credentials)
├── tests/
│   ├── unit/               Vitest: validateQuestions, game.js, routes.js with the in-memory Redis
│   ├── api/                `npm run test:api` against a running server
│   └── simulate.js         Load simulation against a deployment
├── index.html
├── vercel.json
├── vite.config.js
└── package.json
```

Vercel creates one function per file in `api/`. Keeping a single `api/index.js` with its own routing means fewer cold starts and one place for shared code.

## Routing (`vercel.json`)

```json
{
  "framework": "vite",
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "functions": {
    "api/index.js": { "includeFiles": "questions/**" }
  },
  "rewrites": [
    { "source": "/api/:path*", "destination": "/api?route=:path*" },
    { "source": "/host", "destination": "/index.html" },
    { "source": "/host/:path*", "destination": "/index.html" }
  ]
}
```

`includeFiles` puts the built-in question files in the function, which reads them with `fs`. `api/index.js` reads the `route` query parameter (falling back to the URL path) and dispatches. The React app checks `location.pathname` to show the player app (`/`) or the admin app (`/host` and its pages: `/host/quizzes`, `/host/reports`, `/host/reports/<id>`, `/host/dev`, and `/host/stage` for a second screen).

## Game state machine

```
lobby ──start──► get_ready (5 s) ──► question (40 s) ──► reveal (6 s) ──┬─► top3 ──next──► question …
                                         ▲     admin: End timer  │       │   (manual, or auto after 8 s)
                                         └───────────────────────┘       └─► podium (after the last question)
any phase ──new_game──► lobby (players kept, scores reset)
```

| Phase | Ends when | Phone shows | Big screen shows |
|---|---|---|---|
| `lobby` | Admin clicks Start | Pending or "You're in" | QR code, waiting room, accepted players |
| `get_ready` | 5 s pass | "Get ready" | Countdown 5…1 |
| `question` | 40 s pass (+ 1 s, see Timing), or the admin clicks End timer. It doesn't end early when everyone has answered, because players can change their answer until the time is up | Question and 4 buttons; the chosen one can be changed | Question, timer, "12 / 25 answered" |
| `reveal` | 6 s pass | Own reaction: 🔥 / 🤦 "Bruh." / 😴 | Correct answer, answer counts |
| `top3` | Admin clicks Next, or 8 s with auto-advance | Top 3 and own rank | Top 3 |
| `podium` | Admin starts a new game | Own final rank, top 3, confetti for the top 3 | Podium (3rd, 2nd, 1st revealed in turn), confetti |

`tick(game, now, { quiz, players, answers, command })` in `server/game.js` is a pure function that returns the next state and the updated player records. It runs inside `GET /api/host/state` under a short Redis lock (`SET quiz:lock <token> NX PX 3000`, released with a compare-and-delete script), so two overlapping admin polls can never apply the same transition twice.

To keep the dashboard poll cheap, the server first reads the state without the lock and checks `needsAdvance()`. Only when a transition is due (or a fix-up is needed, see below) does it take the lock, read everything again, and write. If the lock is busy, the poll just returns the current state; the next poll tries again.

The dashboard poll also fixes two things a player request can't safely write: it accepts players who joined while Auto-accept was being turned on, and it keeps `acceptedCount` in `quiz:game` up to date.

**Late joiners.** A player accepted during a game starts with 0 points and can answer from the next question (`fromQ = q + 1`).

**The admin dashboard must stay open during the game,** because its polling moves the game forward. If it is closed, the game pauses at the current phase and resumes when it is reopened.

## Redis data model

All keys start with `quiz:`. The quiz library (`quiz:library`, `quiz:catalog`) and the reports (`quiz:reports`, `quiz:report_index`) are kept until they are deleted; every other key expires after 24 hours (sign-in failures after 15 minutes).

| Key | Type | Content |
|---|---|---|
| `quiz:library` | hash, no expiry | quiz id → `{ title, seconds, questions }` with answers, for the quizzes created, duplicated, or imported in the dashboard. Never sent to players |
| `quiz:catalog` | string (JSON), no expiry | `[ { id, title, count, seconds } ]` for the library quizzes, in creation order: what the dashboard lists, without the questions |
| `quiz:active` | string (JSON) | Copy of the quiz being played, with answers, stored at `start`. Editing or deleting the library quiz doesn't change a game in progress. Never sent to players |
| `quiz:game` | string (JSON) | Public game state (below) |
| `quiz:player:<pid>` | string (JSON) | `{ pid, name, status, score, timeUsed, joinedAt, fromQ, last: { q, choice, correct, points }, rank }` |
| `quiz:players` | set | All player ids |
| `quiz:names` | hash | lowercase nickname → pid (makes nicknames unique with `HSETNX`) |
| `quiz:answers:<q>` | hash | pid → `{ choice, at }` for question number `q` (`HSET`: a changed answer replaces the earlier one until the deadline). Gets its expiry at the reveal |
| `quiz:answered:<pid>` | string (JSON) | `{ startedAt, choice }` of the player's last stored answer, so a refreshed phone knows it already answered (read in the same `MGET` as the state) |
| `quiz:lock` | string | Short lock for `tick()` and admin actions |
| `quiz:stats` | string (JSON) | Statistics of the current game: `{ quizId, quizTitle, seconds, total, startedAt, questions: [ … ] }`, one record per question added at its reveal (shape in [API.md](API.md#get-apihoststatesvstatsversion)). Written only under the lock; never sent to players |
| `quiz:reports` | hash, no expiry | report id → the full report of a finished game (statistics and final ranking) |
| `quiz:report_index` | string (JSON), no expiry | Report summaries, newest first, at most 100 (older reports are deleted from `quiz:reports`) |
| `quiz:login_fail:<ip>` | string (counter), 15 min | Failed admin sign-ins from one IP address (`INCR`, expiry set on each failure). At 10, sign-in is refused until it expires |

Built-in quizzes are not in Redis: the server reads `questions/*.json` (bundled with the function) when it needs them, and they can't be changed from the dashboard. Library quizzes are normalized by `validateQuestions` before they are stored, and the library holds at most 50 quizzes. Every locked write refreshes the 24-hour expiry of `quiz:active`, the player set, and the names hash, so nothing a game needs can expire during a class.

`quiz:game` example during a question:

```json
{
  "phase": "question",
  "quizId": "quiz2_with_imports",
  "quizTitle": "Quiz 2: Python fundamentals (with imports)",
  "q": 3,
  "total": 15,
  "seconds": 40,
  "startedAt": 1765942800000,
  "deadline": 1765942840000,
  "phaseEndsAt": 1765942840000,
  "question": { "section": "Variables", "text": "…", "code": "…", "options": ["…", "…", "…", "…"] },
  "acceptedCount": 27,
  "autoAccept": false,
  "autoNext": false,
  "reveal": null,
  "top3": [],
  "version": 42
}
```

`phaseEndsAt` is when the current timed phase ends (`get_ready`, `question`, `reveal`, or `top3` with auto-advance), or `null`. `quiz:game` is only written by admin requests, under the lock. In the lobby, `quizId`, `quizTitle`, `total`, and `seconds` describe the selected quiz; the game itself reads its questions from `quiz:active`.

At the reveal, `reveal` becomes `{ "correctIndex": 1, "counts": [3, 18, 4, 2] }`. The correct answer is only written to `quiz:game` at that moment.

`quiz:game` also holds `statsVersion` (raised each time `quiz:stats` changes) and `reportId` (set at `podium`, cleared at `start`).

### Statistics and reports

Statistics are written in the same locked transaction as the phase change that produces them, by `trackStats()` in `server/routes.js` using the pure functions in `server/stats.js`:

| Transition | Statistics |
|---|---|
| `lobby` → `get_ready` (`start`) | New `quiz:stats` for the game; `reportId` cleared |
| `question` → `reveal` | A record for the question: counts, correct, incorrect, no answer, average answer time, and `[choice, ms, points]` per player who could answer |
| → `podium` (with at least one question played) | A report (statistics plus final ranking) added to `quiz:reports` and `quiz:report_index`; `reportId` set |

The dashboard's poll sends `sv=<statsVersion>`; the server reads `quiz:stats` only when the version changed, so the statistics cost one extra `GET` per question, not per poll. Accuracy, participation, and average time are computed from the records by `shared/kpis.js`, on the dashboard and in the report summaries.

## Requests per poll

| Request | Redis commands |
|---|---|
| Player `GET /api/state` | 1 (`MGET quiz:game quiz:player:<pid> quiz:answered:<pid>`) |
| Player `POST /api/answer` | 3 (`MGET quiz:game quiz:player:<pid> quiz:answered:<pid>`, then one pipelined request: `HSET quiz:answers:<q>`, `SET quiz:answered:<pid>`). The same answer again: 1 (`MGET`) |
| Player `POST /api/join` | 7, once per player |
| Admin `GET /api/host/state` | 3 (lobby) or 4 (question) in two pipelined requests: `MGET quiz:game quiz:catalog`, `SMEMBERS`, `MGET` players, `HKEYS` answers. Plus `GET quiz:stats` when `sv` differs from `statsVersion` (about once per question). At a transition, plus the lock, a full read (with `GET quiz:active`, or `HGET quiz:library` for the selected quiz in the lobby), and one transaction with one write per player |
| Admin sign-in `POST /api/auth/login` | 1 (`GET quiz:login_fail:<ip>`); a failure adds `INCR` and `EXPIRE` |
| Admin reports (`/api/host/reports`, `/api/host/report`) | 1 (`GET quiz:report_index` or `HGET quiz:reports`); a delete takes the lock and writes both keys |
| Admin quiz library (`/api/host/quiz`, `/api/host/questions`) | Rare. A read is 1 `HGET`; a change takes the lock, does the full read, and writes `quiz:library`, `quiz:catalog`, and the game in one transaction |

Player polls never write, and the reveal precomputes each player's result and rank into their own key, so a phone needs only one command per poll. Every write of a transition goes in one `MULTI` transaction, so a phone never sees the new phase without its own result. `tests/unit/routes.test.js` checks these counts.

## Timing and clocks

- Every response includes `serverNow` (milliseconds). The client keeps `offset = serverNow − Date.now()` and shows `remaining = deadline − (Date.now() + offset)`. Phones with a wrong clock still show the right countdown.
- Scoring uses the **server's** time when the answer arrives: `elapsed = at − startedAt`.
- Answers are accepted until `deadline + 500 ms` to allow for network delay.
- `tick()` ends a question at `deadline + 500 ms + 500 ms`. The extra 500 ms lets an answer accepted at the end of the grace finish writing before the question is scored. (When the admin clicks End timer, it doesn't wait.)

## Scoring and ranking

- Correct: `round(500 + 500 × (1 − elapsed / seconds))`, so 500 to 1,000 points. Wrong or no answer: 0.
- Scores are applied at the reveal, not when a player taps.
- Ranking: higher score first; ties go to the lower total answer time; then the earlier join.

## Security

| Risk | Protection |
|---|---|
| Students opening the dashboard | `/host` asks for the admin email and password (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, compared in constant time). Sign-in returns a session token, valid for 12 hours, that every `/api/host/*` request sends as `Authorization: Bearer …` |
| Forged or stolen sessions | The token is `base64url(payload).base64url(HMAC-SHA256)`, signed with a key derived from `SESSION_SECRET` (optional), the email, and the password. The server checks the signature in constant time, the email, and the expiry. Changing the password ends every session; the payload holds no secret |
| Guessing the password | 10 failed sign-ins per IP address in 15 minutes, then `429` until the counter expires |
| Statistics leaking answers | `quiz:stats` and reports are only read by admin endpoints; a question's record is written at its reveal |
| Seeing the answer early | Quizzes with answers stay on the server (files, `quiz:library`, `quiz:active`); players only get the question text and options |
| Answering twice | One answer per player (`HSET` keyed by pid); a change replaces it, and only until the deadline. The latest answer's own time sets the speed points, so changing late costs points |
| Knowing the result before the end | A question isn't scored until its deadline (or End timer); the answer endpoint and the phone state say nothing about right or wrong before the reveal |
| Fake or offensive nicknames | Waiting room: the admin accepts or rejects each player (or turns on Auto-accept) |
| Spam joins | Nickname length 1 to 20, at most 200 players, request bodies up to 10 KB |

## Expected usage and free-tier limits

Estimate for one class: 30 players, Quiz 2 (15 questions), about 20 minutes including the lobby.

| Resource | Per quiz | Free limit | Quizzes per month on the free tier |
|---|---|---|---|
| Vercel Function invocations | about 40,000 | 1,000,000 per month ([Vercel Hobby](https://vercel.com/docs/plans/hobby)) | about 25 |
| Upstash Redis commands | about 45,000 | 500,000 per month ([Upstash pricing](https://upstash.com/pricing/redis)) | about 10 |

Redis is the tighter limit. To stretch it: phones poll every 2 s in the lobby and only every 15 s on the podium (enough to notice a new game), and use one Redis database only for this app. A paid Upstash plan is pay-as-you-go if you need more.

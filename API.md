# API

All endpoints live under `/api` and are served by one Vercel Function (`api/index.js`). Requests and responses are JSON. Every response includes `serverNow` (milliseconds since 1970) for the client clock offset.

Errors use this shape, with a matching HTTP status:

```json
{ "error": "That nickname is taken. Try another one.", "code": "name_taken", "serverNow": 1765942801234 }
```

Errors any endpoint can return:

| Error code | Status | When |
|---|---|---|
| `not_found` | 404 | Unknown route |
| `method_not_allowed` | 405 | Wrong HTTP method for the route |
| `bad_json` | 400 | The body is not valid JSON |
| `too_large` | 413 | Body over 10 KB (500 KB for a quiz or a question file) |
| `server_error` | 500 | Unexpected error (logged on the server) |

## `GET /api/health`

No sign-in. Checks that Redis answers.

```json
// 200
{ "ok": true, "redis": true, "prefix": "quiz", "serverNow": 1765942801234 }

// 503
{ "ok": false, "redis": false, "error": "Redis is not reachable. Check the Upstash integration.", "serverNow": 1765942801234 }
```

`prefix` is the `QUIZ_KEY_PREFIX` in use. `npm run test:api` refuses to run on the default prefix while a game is in progress.

## Player endpoints

### `POST /api/join`

Join with a nickname.

```json
// request
{ "name": "Amina" }

// 200
{ "pid": "k3J9xQ2mP0aZ", "name": "Amina", "status": "pending", "serverNow": 1765942801234 }
```

- `status` is `accepted` right away when Auto-accept is on, otherwise `pending`.
- The name is trimmed, inner spaces are collapsed, and it is cut to 20 characters.
- `pid` is 12 letters and digits and always starts with `p`.
- The phone saves `pid` in `localStorage` and sends it with every request.

| Error code | Status | When |
|---|---|---|
| `name_required` | 400 | Empty name after trimming |
| `name_taken` | 409 | Same nickname, case-insensitive |
| `game_full` | 403 | 200 players already |

### `GET /api/state?pid=<pid>`

Called every second by each phone. Returns the public game state plus the player's own data.

```json
{
  "serverNow": 1765942812000,
  "phase": "reveal",
  "quizTitle": "Quiz 1: Data types, variables, and conditionals",
  "q": 2,
  "total": 10,
  "seconds": 40,
  "startedAt": 1765942770000,
  "deadline": 1765942810000,
  "phaseEndsAt": 1765942817000,
  "question": { "section": "Data types", "text": "What does this code print?", "code": "print(\"5\" + \"5\")", "options": ["10", "55", "5 + 5", "An error"] },
  "reveal": { "correctIndex": 1, "counts": [3, 18, 4, 2] },
  "top3": [ { "rank": 1, "name": "Amina", "score": 1984 } ],
  "playerCount": 27,
  "me": {
    "name": "Sara",
    "status": "accepted",
    "score": 940,
    "rank": 6,
    "fromQ": 1,
    "answeredThisQuestion": true,
    "choice": 0,
    "last": { "q": 2, "choice": 0, "correct": false, "points": 0 }
  }
}
```

- `question` is set only in `question` and `reveal` (otherwise `null`). It never contains the answer.
- `reveal` is set only in `reveal` (otherwise `null`).
- `top3` is filled in `reveal`, `top3`, and `podium` (otherwise `[]`).
- `startedAt` and `deadline` belong to the current question. `phaseEndsAt` is when the current timed phase ends: the get-ready countdown, the question deadline, the reveal pause, or the auto-advance on the top 3 (`null` when the phase waits for the admin).
- `me.answeredThisQuestion` and `me.choice` are the player's current answer, so a phone that was refreshed shows the right button selected. They never say whether it is right: that comes only in `me.last` at the reveal.
- `me.fromQ` is the first question the player can answer. A player accepted during a game starts at the next question, so the phone shows "You'll play from the next question" while `me.fromQ > q`.
- `me` is `null` if the `pid` is unknown (for example, after the admin removed the player). The phone then returns to the Join screen.
- The phone picks its reaction from `me.last` when `me.last.q === q`: correct → 🔥, wrong → 🤦 "Bruh.", missing → 😴.

### `POST /api/answer`

```json
// request
{ "pid": "k3J9xQ2mP0aZ", "q": 3, "choice": 2 }

// 200
{ "ok": true, "serverNow": 1765942815000 }
```

| Error code | Status | When |
|---|---|---|
| `not_accepted` | 403 | Player is pending, rejected, or unknown |
| `too_late` | 409 | Phase is not `question`, `q` doesn't match, the deadline passed (500 ms grace), or the player was accepted during this question |
| `bad_choice` | 400 | `choice` is not 0 to 3 |

A player can change their answer until the deadline (500 ms grace): each new choice replaces the earlier one, and the latest answer counts, with its own time for the speed points. Sending the same choice again returns `200` and keeps the earlier time. The response never says whether the answer is right; phones learn that at the reveal.

## Admin sign-in

### `POST /api/auth/login`

The admin signs in with the email and password set on the server (`ADMIN_EMAIL`, `ADMIN_PASSWORD`). The email is not case-sensitive.

```json
// request
{ "email": "teacher@example.com", "password": "…" }

// 200
{ "ok": true, "token": "eyJlIjoi….Xk2…", "email": "teacher@example.com", "expiresAt": 1765985999000 }
```

| Error code | Status | When |
|---|---|---|
| `wrong_login` | 401 | Wrong email or password ("Wrong email or password.") |
| `too_many_attempts` | 429 | 10 failed sign-ins from one IP address in 15 minutes. Wait, then try again |
| `not_configured` | 503 | `ADMIN_EMAIL` or `ADMIN_PASSWORD` is not set on the server |

The token is a signed session (HMAC-SHA256), valid for 12 hours. It holds only the email and the expiry; nothing is stored in Redis. Changing `ADMIN_EMAIL`, `ADMIN_PASSWORD`, or `SESSION_SECRET` ends every session. The dashboard keeps the token in `localStorage` and signs out when it expires.

## Admin endpoints

Every admin request needs `Authorization: Bearer <token>` (from `/api/auth/login`). Missing, wrong, or expired token → `401 { "code": "unauthorized" }` ("Your session has ended. Sign in again."). If the admin login is not configured → `503 { "code": "not_configured" }`.

### `GET /api/host/state?sv=<statsVersion>`

Called every second by the dashboard. **Runs `tick()` first,** so this request is what moves the game forward. Returns everything in `/api/state` (without `me`), plus:

```json
{
  "players": {
    "pending":  [ { "pid": "…", "name": "Omar", "joinedAt": 1765942790000 } ],
    "accepted": [ { "pid": "…", "name": "Amina", "joinedAt": 1765942780000, "score": 1984, "rank": 1 } ],
    "rejected": [ { "pid": "…", "name": "xX_420_Xx", "joinedAt": 1765942785000 } ]
  },
  "answeredCount": 12,
  "autoAccept": false,
  "autoNext": false,
  "quizzes": [
    { "id": "quiz1", "title": "Quiz 1: …", "count": 10, "seconds": 40, "builtIn": true },
    { "id": "week_3_loops", "title": "Week 3: Loops", "count": 12, "seconds": 30, "builtIn": false }
  ],
  "quizId": "quiz1",
  "statsVersion": 4,
  "reportId": null,
  "stats": { … }
}
```

- `pending` and `rejected` are newest first; `accepted` is in join order.
- `answeredCount` counts the players who can answer this question and did. During `reveal` it is the sum of the counts.
- `quizzes` lists every quiz: the built-in ones (from `questions/`, read-only) first, then the library (created, imported, or duplicated in the dashboard) in creation order.
- The first request after a deploy (or after the game keys expired) creates the game with the first quiz selected.
- `statsVersion` goes up each time the game's statistics change (at `start`, and at each question's reveal). `stats` is in the response only when `sv` is given and differs from `statsVersion`, or when this request moved the game to another phase. So the dashboard sends the last `statsVersion` it received and reads the statistics (one more Redis `GET`) about once per question; `-1` always gets them. `stats` is `null` before the first game starts. After `new_game` it still holds the last game until the next `start`.
- `reportId` is the id of the report saved when the game reached `podium` (see Reports), and `null` from the next `start`.

`stats` (for the dashboard only, never sent to players):

```json
{
  "quizId": "quiz1",
  "quizTitle": "Quiz 1: …",
  "seconds": 40,
  "total": 10,
  "startedAt": 1765942800000,
  "questions": [
    {
      "q": 1,
      "section": "Variables",
      "text": "What does this code print?",
      "code": "x = 5\nprint(x)",
      "options": ["5", "x", "Error", "None"],
      "correctIndex": 0,
      "counts": [9, 1, 2, 0],
      "correct": 9,
      "incorrect": 3,
      "noAnswer": 1,
      "avgMs": 7420,
      "results": { "k3J9xQ2mP0aZ": [0, 5210, 870], "Zp1…": [null, null, 0] }
    }
  ]
}
```

- A question record is added when the question moves to `reveal`, so the correct answer is never in it before the reveal.
- `results` maps each player who could answer that question to `[choice, ms, points]`: the choice (0 to 3) or `null` for no answer, the answer time in milliseconds, and the points won. Players who joined later have no entry.
- `avgMs` is the average answer time of the answers given (`null` if none).

### `POST /api/host/action`

One endpoint for all admin actions: `{ "action": "<name>", ...params }`.

| Action | Params | Allowed in | Effect |
|---|---|---|---|
| `accept` | `pid` | any | Pending or rejected → accepted |
| `reject` | `pid` | any | Pending → rejected (the phone shows "Not accepted") |
| `accept_all` | | any | All pending → accepted |
| `auto_accept` | `value: true/false` | any | New joins are accepted automatically; turning it on also accepts everyone pending |
| `kick` | `pid` | any | Removes the player and frees the nickname |
| `select_quiz` | `quizId` | `lobby` | Chooses the quiz for the next game (built-in or library) |
| `start` | | `lobby` | Needs at least 1 accepted player → `get_ready`. Stores a copy of the selected quiz (`quiz:active`), so editing the library can't change a game in progress |
| `next` | | `question`, `reveal`, `top3` | Ends the timer, skips the reveal pause, or starts the next question |
| `auto_next` | `value: true/false` | any | After `top3`, move on automatically after 8 s |
| `new_game` | | any | Back to `lobby`; keeps players, resets scores. If the quiz was deleted during the game, the first quiz is selected |
| `clear_players` | | any | Removes everyone; back to `lobby` |

Response: the same body as `GET /api/host/state`.

| Error code | Status | When |
|---|---|---|
| `unknown_action` | 400 | Missing or unknown `action` |
| `unknown_player` | 404 | No player with that `pid` |
| `unknown_quiz` | 404 | No quiz with that `quizId` |
| `wrong_phase` | 409 | The action is not allowed in this phase |
| `wrong_status` | 409 | `reject` on a player who is already accepted (use `kick`) |
| `no_players` | 409 | `start` with no accepted player |
| `busy` | 409 | Another admin request holds the lock. Try again in a moment; the dashboard retries automatically |

`start`, `next`, `new_game`, and `clear_players` change the phase through `tick()`, under the lock.

### Quiz library

Built-in quizzes come from `questions/*.json` and are read-only. The library holds the quizzes created, duplicated, or imported in the dashboard; it is kept in Redis with no expiry (at most 50 quizzes). Library changes are allowed in every phase: a game in progress plays the copy stored at `start`. In the lobby, the selected quiz follows the change (see each endpoint).

A quiz has the shape of one quiz in a question file, with the timer per quiz:

```json
{
  "title": "Week 3: Loops",
  "seconds": 30,
  "questions": [
    { "id": "week3_1", "section": "Loops", "question": "What does this code print?", "code": "for i in range(3):\n    print(i)", "options": ["0 1 2", "…", "…", "…"], "answer": 0 }
  ]
}
```

#### `GET /api/host/quiz?id=<quizId>`

One quiz, with answers, for the editor and for export: `{ "quiz": { "id", "title", "seconds", "questions", "builtIn" } }`. Unknown id → `404 unknown_quiz`.

#### `PUT /api/host/quiz`

Create a quiz (no `id`) or replace a library quiz (with its `id`). Maximum 500 KB. The body is a quiz as above; question ids are optional and generated when missing.

```json
// 200: id of the saved quiz, and the updated list
{ "ok": true, "id": "week_3_loops", "quizzes": [ … ] }

// 422: every problem, in plain English
{ "ok": false, "code": "invalid_quiz", "errors": [ "Question 2: mark the correct answer." ] }
```

- A new quiz gets an id made from its title (`Week 3: Loops` → `week_3_loops`, then `week_3_loops_2`, …). In the lobby it becomes the selected quiz.
- Saving the selected quiz in the lobby updates the title, question count, and timer the lobby shows.

| Error code | Status | When |
|---|---|---|
| `invalid_quiz` | 422 | The quiz breaks a rule in [QUESTIONS.md](QUESTIONS.md); `errors` lists every problem |
| `built_in` | 409 | `id` is a built-in quiz (duplicate it instead) |
| `unknown_quiz` | 404 | `id` is not in the library |
| `library_full` | 409 | Creating a 51st quiz |

#### `DELETE /api/host/quiz?id=<quizId>`

Deletes a library quiz. Response: `{ "ok": true, "id", "quizzes": [ … ] }`. If it was selected in the lobby, the first quiz is selected. Built-in quiz → `409 built_in`; unknown id → `404 unknown_quiz`.

#### `POST /api/host/questions`

Import a question file into the library (the dashboard's Dev tools page). The body is the file itself (see [QUESTIONS.md](QUESTIONS.md)). Maximum 500 KB. Each quiz in the file is added with its id; a quiz with the id of a library quiz replaces it, and one with the id of a built-in quiz is saved as `<id>_copy`. In the lobby, the first imported quiz becomes the selected quiz.

```json
// 200
{
  "ok": true,
  "imported": [
    { "id": "week3", "title": "Week 3", "count": 12, "replaced": false, "renamedFrom": null },
    { "id": "quiz1_copy", "title": "My quiz 1", "count": 10, "replaced": false, "renamedFrom": "quiz1" }
  ],
  "quizzes": [ … ]
}

// 422
{ "ok": false, "code": "invalid_questions", "errors": [ "Quiz \"quiz1\", question 4: \"answer\" must be 0, 1, 2, or 3." ] }
```

`library_full` (409) if the import would make the library larger than 50 quizzes.

### Reports

When a game reaches `podium`, the server saves a report: the statistics above, plus the final ranking. Reports are kept in Redis with no expiry (the 100 most recent; older ones are deleted).

#### `GET /api/host/reports`

The reports, newest first:

```json
{
  "reports": [
    {
      "id": "gm4k2x9a0",
      "quizId": "quiz1",
      "quizTitle": "Quiz 1: …",
      "startedAt": 1765942800000,
      "endedAt": 1765943460000,
      "questions": 10,
      "players": 24,
      "accuracy": 0.62,
      "participation": 0.91,
      "avgMs": 8120,
      "avgScore": 5480,
      "winner": { "name": "Amina", "score": 9120 }
    }
  ]
}
```

- `accuracy`: correct answers ÷ every answer the players could give (no answer counts as not correct).
- `participation`: answers given ÷ every answer the players could give.
- `accuracy`, `participation`, and `avgMs` are `null` when there is nothing to count.

#### `GET /api/host/report?id=<id>`

One report: `{ "report": { "id", "quizId", "quizTitle", "seconds", "total", "startedAt", "endedAt", "questions": [ … ], "players": [ { "pid", "name", "score", "rank", "timeUsed", "fromQ" } ] } }`. `questions` has the shape of `stats.questions`; `players` is in ranking order. Unknown id → `404 unknown_report`.

#### `DELETE /api/host/report?id=<id>`

Deletes a report. Response: `{ "ok": true, "reports": [ … ] }`. Unknown id → `404 unknown_report`.

## Handler sketch

```js
// api/index.js
import { handle } from "../server/routes.js";

export default {
  async fetch(request) {
    return handle(request);
  },
};
```

`server/routes.js` reads `route` from the query string (set by the rewrite in `vercel.json`, falling back to the URL path), checks the method, the admin session where needed, and calls the store and game modules. Every response has `Cache-Control: no-store`.

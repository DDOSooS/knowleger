# Testing

Three levels: fast unit tests for the game logic, a load simulation against a deployment, and a manual test with real phones.

## 1. Unit tests (Vitest)

`server/game.js` and `shared/validateQuestions.js` are pure functions, so they are tested without Redis or a network. Run with `npm test`.

`npm test` also runs `tests/unit/routes.test.js`: every endpoint through `server/routes.js` and `server/store.js`, with an in-memory Redis and a fake clock. It covers the API checks in section 2, plays a full quiz, and checks the Redis command counts (one `MGET` per player poll).

### `tick(game, now)`

- [ ] `get_ready` becomes `question` after 5 s, with `startedAt` and `deadline = startedAt + seconds × 1000`.
- [ ] `question` becomes `reveal` at the deadline (after the 500 ms answer grace and 500 ms settle time, see ARCHITECTURE.md).
- [ ] `question` does not end early when every player has answered: it runs to the deadline, unless the admin clicks End timer.
- [ ] `reveal` becomes `top3` after 6 s, or `podium` after the last question.
- [ ] `top3` stays until `next`, or moves on after 8 s when `autoNext` is on.
- [ ] Calling `tick` twice with the same `now` changes nothing the second time.

### Scoring and ranking

- [ ] Correct at 0 s → 1,000 points; correct at 40 s → 500; wrong → 0; no answer → 0.
- [ ] Ties are broken by lower total answer time, then by earlier join.
- [ ] Late joiners start with 0 and only score from the next question.
- [ ] `top3` has fewer than 3 rows when fewer than 3 players are accepted.

### Approval

- [ ] A join is `pending` when Auto-accept is off, and `accepted` when it is on.
- [ ] Turning Auto-accept on accepts everyone pending.
- [ ] Rejected and pending players can't answer (`not_accepted`).
- [ ] Nicknames are unique ignoring case; `kick` frees the name.

### Admin sign-in

- [ ] The right email (any case) and password return a token; a wrong one returns `401 wrong_login`.
- [ ] Every admin endpoint returns `401 unauthorized` without a token, with a forged or tampered one, after 12 hours, and after the password changes.
- [ ] 10 failures from one IP address return `429 too_many_attempts` (another address still works); it lifts after 15 minutes.
- [ ] Without `ADMIN_EMAIL` or `ADMIN_PASSWORD` the server returns `503 not_configured`.

### Statistics and reports

- [ ] A question's record is added at its reveal, with counts, correct, incorrect, no answer, average time, and each eligible player's result; late joiners have no result.
- [ ] The host poll reads `quiz:stats` only when `sv` differs from `statsVersion`.
- [ ] At the podium a report is saved with the KPIs and ranking (`tests/unit/stats.test.js` checks the KPI maths); reports have no expiry and survive `clear_players`; at most 100 are kept.
- [ ] A new game starts new statistics; deleting a report removes it from the list.

### Question validation

- [ ] The three built-in files pass; the template and an exported quiz import back unchanged.
- [ ] Each rule in [QUESTIONS.md](QUESTIONS.md) has a failing example with the expected error message.
- [ ] A file with several errors returns all of them.

## 2. API tests (local)

Run `QUIZ_KEY_PREFIX=quiz_test vercel dev` (or `npm run dev:local`, which needs no account), then `npm run test:api`. It signs in with `ADMIN_EMAIL` and `ADMIN_PASSWORD` (default `admin@example.com` / `dev`, the `dev:local` defaults). The script uses `fetch` against `http://localhost:3000` (or `API_URL`) and a separate `QUIZ_KEY_PREFIX` so it never touches real game data: it refuses to run on the default prefix while a game is in progress. It imports a 2-question quiz with a 10-second timer and deletes it at the end.

- [ ] A wrong sign-in returns `401`; admin endpoints and reports return `401` without a session.
- [ ] The statistics are recorded at each reveal, and a report is kept when the game ends (the test deletes it).
- [ ] `/api/state` never includes the correct answer during `question`.
- [ ] A player can change their answer before the deadline; the latest answer and its time count, and the same answer again keeps the earlier time.
- [ ] Nothing in `/api/state` or `/api/answer` says whether an answer is right before the reveal.
- [ ] An answer after `deadline + 500 ms` returns `too_late`.
- [ ] Importing an invalid file returns `422` with the error list; importing during a game doesn't change the game.

### Quiz library (unit tests)

- [ ] Create, read, update, and delete a quiz; a new quiz gets an id from its title and is selected in the lobby.
- [ ] An invalid quiz returns `422` with every problem; built-in quizzes can't be changed or deleted (`built_in`); the library stops at 50 quizzes.
- [ ] The library has no expiry and survives `clear_players` and an expired game.
- [ ] A game plays the quiz as it was at `start`, even if it is edited or deleted during the game.
- [ ] Importing renames a built-in id to `<id>_copy` and replaces a library quiz with the same id.

## 3. Load simulation

`tests/simulate.js` plays a full game against any deployment:

```bash
node tests/simulate.js --url https://<preview-or-prod> --email teacher@example.com --players 40 --quiz quiz1 --seconds 10
```

- Imports a copy of the quiz with the shorter timer, joins 40 virtual players, accepts them through the admin API, and starts the quiz. It refuses to run if a game seems to be in progress (use `--force` to clear it), and removes the players and deletes its copy of the quiz and the game's report at the end (`--keep` to skip).
- It signs in first. `ADMIN_EMAIL` and `ADMIN_PASSWORD` come from the environment, `.env.local`, or `--email` and `--password`.
- Each player polls every second and answers at a random time, right about 60% of the time.
- One virtual admin polls every second and clicks Next on the top 3 screen.
- At the end it prints: errors, p95 response time, the final top 3, and the number of requests sent.

Pass criteria:

- [ ] 0 errors other than expected `too_late`.
- [ ] p95 response time under 400 ms.
- [ ] The final ranking matches a ranking computed from the simulator's own answer log.

Run it with `--seconds 10` to keep Redis usage low.

## 4. Manual test before class

Use 2 or 3 real phones (iPhone and Android if possible) on the classroom Wi-Fi or mobile data.

- [ ] Scan the QR code from the projector at the back of the room.
- [ ] Join → see "Waiting for the host" → accept on the dashboard → phone moves to the lobby.
- [ ] Reject a phone → it shows "Not accepted" → try another name.
- [ ] Play 2 questions: one correct (🔥), one wrong (🤦 "Bruh."), one phone doesn't answer (😴).
- [ ] On one phone, change the answer twice before the time is up: the last choice is the one scored, and no phone shows right or wrong before the timer ends, even when everyone has answered.
- [ ] Top 3 appears between questions on both the projector and the phones.
- [ ] Lock a phone for 20 seconds, unlock it: it catches up with the right screen and score.
- [ ] Refresh a phone mid-game: same player, same score.
- [ ] Finish the quiz: the podium reveals 3rd, 2nd, 1st, with confetti.
- [ ] Press **Present** (`P`) and check that no admin controls are visible on the projector until you hover at the bottom; Escape leaves it.
- [ ] Open **New window** on a second screen: it follows the game, and keeps working when the dashboard tab is reloaded.
- [ ] During the game, the live overview's KPIs, player matrix, and question statistics update after each reveal.
- [ ] After the podium, the game is in **Reports**; its CSV opens in a spreadsheet.
- [ ] Sign out, then sign in again with the wrong password: "Wrong email or password."

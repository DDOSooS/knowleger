# Build plan

Goal: a Vercel-hosted live quiz for the Accelerated Python Fundamentals Lab, built in React and JavaScript, that loads its questions from `.json` files.

The current laptop version (Python `server.py` + React build) already has the screens, the reactions, and the podium. This plan moves the game logic to Vercel Functions with Redis, and adds the admin waiting room and the question upload.

## Requirements

| # | Requirement | Where it is specified |
|---|---|---|
| R1 | Admin dashboard to accept players one by one, with **Accept all** and an **Auto-accept** switch | [UI_SPEC.md](UI_SPEC.md) H2, [API.md](API.md) |
| R2 | QR code that opens the join page; players wait in the lobby until the quiz starts | UI_SPEC H1, P2–P4 |
| R3 | 40 seconds per question, then the game moves on automatically | [ARCHITECTURE.md](ARCHITECTURE.md#game-state-machine) |
| R4 | When time is up, each player sees a reaction (correct / "Bruh." / too slow) | UI_SPEC P7 |
| R5 | Then the top 3 leaderboard, then the next question | ARCHITECTURE state machine, UI_SPEC P8, H7 |
| R6 | Final leaderboard with a podium at the end | UI_SPEC P9, H8 |
| R7 | React + JavaScript; questions come from `.json` files | [QUESTIONS.md](QUESTIONS.md) |
| R8 | Hosted on Vercel | [DEPLOYMENT.md](DEPLOYMENT.md) |

## Phase 1: Project setup (about 1 hour)

- [x] Create the project with Vite + React (JavaScript) and Tailwind CSS 4. (Not a git repository yet.)
- [x] Add the folder structure from ARCHITECTURE.md, `vercel.json`, and `api/index.js` with a `GET /api/health` route.
- [x] ~~Copy the existing React screens~~ The laptop version turned out to be plain HTML and JavaScript, so the React screens, Tailwind theme, and `Confetti` were built from UI_SPEC.md. The three question banks were split from `quiz_questions.json`, and every "What does this code print?" answer was checked by running the code.
- [x] Add Vitest and ESLint; scripts `dev`, `build`, `test`, `test:api`, `lint` (plus `dev:local` and `simulate`).
- [ ] Deploy to Vercel, add Upstash Redis and `ADMIN_PASSWORD`.

**Done when:** the deployed `/api/health` returns `{ ok: true, redis: true }`.

## Phase 2: Game logic and API (about 4 hours)

- [x] `shared/validateQuestions.js` with unit tests.
- [x] `server/game.js`: `tick`, scoring, ranking, `top3`, with unit tests (see TESTING.md).
- [x] `server/store.js`: key names, `MGET` for player polls, `HSET` for answers (players can change them until the deadline), `HSETNX` for names, the tick lock, 24-hour expiry.
- [x] `server/routes.js`: every endpoint in API.md, admin password check, error codes, `serverNow` in every response.
- [x] Create the game at the first request, with the first built-in quiz selected.
- [x] Quiz library: `GET`/`PUT`/`DELETE /api/host/quiz`, import with `POST /api/host/questions`; saved quizzes don't expire, and a game plays a copy taken at `start`.

**Done when:** all unit tests pass and `npm run test:api` passes against `vercel dev`. (Unit tests pass; `test:api` passes against `npm run dev:local`. Run it against `vercel dev` once Redis is connected.)

## Phase 3: Player app (about 3 hours)

- [x] `lib/api.js`: `usePoll`, `useServerClock` (offset from `serverNow`), saved `pid`.
- [x] Screens P1 to P9, including the new Pending (P2) and Not accepted (P3) screens.
- [x] Reaction screens with the three styles and random captions.
- [x] Top 3 between questions (replaces the old top 5).
- [x] Poll every 2 s in the lobby, 1 s during the game. On the podium, poll only every 15 s instead of stopping, so phones notice a new game.

**Done when:** a phone can join, wait, play, and finish against `vercel dev`.

## Phase 4: Admin dashboard (about 4 hours)

- [x] Sign-in with email and password (`ADMIN_EMAIL`, `ADMIN_PASSWORD`); a signed 12-hour session in `localStorage`; 10 failed attempts per IP in 15 minutes.
- [x] QR code from `window.location.origin` (`qrcode` package).
- [x] Waiting room: Accept, Reject, Accept all, Auto-accept, pending count badge.
- [x] Web app with a sidebar and pages: **Live overview** (status, KPIs, stage preview, players, questions), **Quizzes** (cards: play next, new, edit, duplicate, delete), **Reports**, **Dev tools** (import `.json` with in-browser validation and an error list, export, template).
- [x] Quiz editor: title, timer, questions with section, code, four answers, and the correct one; live validation; move and delete questions.
- [x] Knowlers design: dark teal and green palette, pill buttons, circle avatars, KPI rings, on the dashboard, the stage, and the phones.
- [x] Stage screens H1 to H8 (container-scaled), keyboard shortcuts, Present mode, and a stage window for a second screen (`/host/stage`).
- [x] Statistics recorded at each reveal (`quiz:stats`): KPI band, player × question matrix, per-question answer breakdown; a report saved at the podium (`quiz:reports`), with a Reports page and CSV export.

**Done when:** the full flow works from the dashboard with 3 browser tabs as players.

## Phase 5: Testing and polish (about 2 hours)

- [ ] `tests/simulate.js` load test with 40 players on a preview deployment (pass criteria in TESTING.md). (Written; passes against `npm run dev:local`.)
- [ ] Manual test with real phones on the classroom network.
- [x] `prefers-reduced-motion` (every animation has `motion-reduce:animate-none`; no confetti), color contrast (answer text is 20 px bold, so white on rose and emerald passes as large text), and tap targets (answer buttons 64 px, other phone buttons 56 px).
- [ ] README with the final URLs and a screenshot of each main screen. (Screenshots added; URLs after the deploy.)

**Done when:** every checklist in TESTING.md is ticked.

## Phase 6: Launch

- [ ] Production deploy; optional custom domain.
- [ ] Run the "Before each class" checklist in DEPLOYMENT.md.
- [ ] After the first class, note any problems and check Redis and Vercel usage.

## Out of scope for now

- Several games running at the same time (one game per deployment; use `QUIZ_KEY_PREFIX` for a second one).
- Student accounts (reports identify players by nickname only).
- Image questions or more than 4 options.

## Decisions to confirm

1. **Rejected players:** can they try again with a new name (current plan), or are they blocked until the next game?
2. **Question upload:** decided: quizzes are created and edited in the dashboard; importing a `.json` file is in Dev tools.
4. **Admin accounts:** one admin (email and password in the environment). More admins, or a password reset, would need accounts stored in Redis.
3. **Redis free tier:** about 10 quizzes per month for 30 students. Is that enough, or should the plan include a paid Upstash plan?

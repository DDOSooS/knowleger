# Knowlers

Knowlers is a live classroom quiz for the **Accelerated Python Fundamentals Lab**, hosted on Vercel.

Students scan a QR code, wait in a lobby until the admin accepts them, and answer 40-second questions on their phones. After each question, every phone shows its own reaction (correct, "Bruh.", or "Too slow"), the big screen shows the top 3, and the next question starts. The game ends with a podium.

## Features

- Admin web app with email and password sign-in: a live overview of the game, a QR code, and a waiting room (**Accept**, **Reject**, **Accept all**, **Auto-accept**)
- Statistics: accuracy, participation, and answer time; a player × question matrix; each question's answer breakdown; a saved report (with CSV) for every finished game
- **Present** mode for the projector, or a separate stage window for a second screen
- 40 seconds per question; players can change their answer until the time is up, and only learn whether it was right at the end
- A personal reaction screen on every phone after each question
- Top 3 leaderboard between questions, final podium with confetti
- Quizzes: built-in `.json` files, plus a library to create, edit, duplicate, and delete quizzes in the dashboard (import and export `.json` in Dev tools)
- React + JavaScript + Tailwind CSS front end, Vercel Functions back end, Upstash Redis for the game state

## Documents

| File | What it covers |
|---|---|
| [PLAN.md](PLAN.md) | Build phases, tasks, and acceptance criteria |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How the app works on Vercel: data model, game state machine, timing, costs |
| [API.md](API.md) | Every endpoint with request and response examples |
| [QUESTIONS.md](QUESTIONS.md) | Question file format and validation rules |
| [UI_SPEC.md](UI_SPEC.md) | Every screen, for the phone and the admin dashboard |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Vercel and Redis setup, environment variables, classroom checklist |
| [TESTING.md](TESTING.md) | Unit tests, load simulation, and the manual test before class |
| [AGENTS.md](AGENTS.md) | Rules for a coding assistant (Claude Code, Copilot) working on this repo |

## Try it locally (no accounts needed)

```bash
npm install
npm run dev:local           # app + API at http://localhost:3000, in-memory Redis
```

- Open `http://localhost:3000/host` and sign in with `admin@example.com` and the password `dev`.
- Open `http://localhost:3000/` in other tabs (or private windows) to join as players.
- To use real phones, open the dashboard at the Wi-Fi address the script prints, and scan the QR code.

## Quick start with Vercel

```bash
npm install
vercel link                 # connect the folder to a Vercel project
vercel env pull .env.local  # download the Redis and admin settings
vercel dev                  # run locally at http://localhost:3000
vercel --prod               # deploy
```

- Players open the production address, for example `https://python-quiz.vercel.app/`
- The admin opens `/host` and signs in with `ADMIN_EMAIL` and `ADMIN_PASSWORD`
- See [DEPLOYMENT.md](DEPLOYMENT.md) for the Redis setup and the checklist before each class

## Checks

```bash
npm test          # unit tests: questions, game logic, and every API route (in-memory Redis)
npm run lint
npm run build
npm run test:api  # against a running server (npm run dev:local or vercel dev)
node tests/simulate.js --url https://<preview> --email <ADMIN_EMAIL> --players 40 --quiz quiz1 --seconds 10
```

## Screenshots

Captured from `npm run dev:local`.

| Admin web app | |
|---|---|
| ![Sign in with email and password](docs/screenshots/a1-signin.png) | ![Live overview in the lobby, with the stage preview](docs/screenshots/a1-live-lobby.png) |
| ![Live overview during a question: progress and KPIs](docs/screenshots/a1-live-question.png) | ![Question statistics after the reveal](docs/screenshots/a1-live-question-stats.png) |
| ![Players: the player × question matrix](docs/screenshots/a1-live-players.png) | ![Quizzes, with each quiz's play history](docs/screenshots/a2-quizzes.png) |
| ![Reports: every finished game](docs/screenshots/a4-reports.png) | ![One report: KPIs, top 3, and each player's answers](docs/screenshots/a5-report.png) |
| ![Quiz editor](docs/screenshots/a3-editor.png) | ![Dev tools: import and export .json](docs/screenshots/a6-dev.png) |

| Stage (Present mode) | |
|---|---|
| ![Question](docs/screenshots/h5-question.png) | ![Reveal with answer counts](docs/screenshots/h6-reveal.png) |
| ![Top 3](docs/screenshots/h7-top3.png) | ![Final podium](docs/screenshots/h8-podium.png) |

| Join | Waiting | Get ready | Question | Correct | Wrong | Too slow | Top 3 | Final |
|---|---|---|---|---|---|---|---|---|
| ![](docs/screenshots/p1-join.png) | ![](docs/screenshots/p2-pending.png) | ![](docs/screenshots/p5-get-ready.png) | ![](docs/screenshots/p6-question-locked.png) | ![](docs/screenshots/p7-correct.png) | ![](docs/screenshots/p7-wrong.png) | ![](docs/screenshots/p7-none.png) | ![](docs/screenshots/p8-top3.png) | ![](docs/screenshots/p9-final-1st.png) |

## Tech stack

| Layer | Choice |
|---|---|
| Front end | React 19, JavaScript, Vite, Tailwind CSS 4 |
| Back end | One Vercel Function (`api/index.js`, Node.js runtime) |
| State | Upstash Redis from the Vercel Marketplace (free tier) |
| QR code | Generated in the browser (`qrcode` npm package) |
| Questions | Built-in JSON files in `questions/`, and a quiz library in Redis |

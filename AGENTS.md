# Guide for coding assistants

Instructions for Claude Code, GitHub Copilot, or any other assistant working on this repository.

## Read first

1. [PLAN.md](PLAN.md): what to build, in which order, and when a phase is done.
2. [ARCHITECTURE.md](ARCHITECTURE.md): the state machine, Redis keys, and timing rules. Follow them exactly.
3. [API.md](API.md), [QUESTIONS.md](QUESTIONS.md), [UI_SPEC.md](UI_SPEC.md) for the details of each part.

## Commands

```bash
npm install
npm run dev        # front end only (Vite)
npm run dev:local  # front end + API at http://localhost:3000, no Vercel CLI; in-memory Redis without .env.local; sign in with admin@example.com / dev
vercel dev         # front end + API at http://localhost:3000 (needs .env.local)
npm test           # Vitest unit tests (includes the API routes with an in-memory Redis)
npm run test:api   # API tests against a running server (vercel dev or dev:local)
npm run simulate -- --url <deployment> --email <ADMIN_EMAIL>   # load simulation (TESTING.md)
npm run lint
npm run build
```

## Rules

- **JavaScript only** (no TypeScript), ES modules, React function components and hooks.
- **Tailwind CSS only** for styling. Custom animations go in `@theme` in `src/index.css`. No other CSS files, no UI libraries.
- **One function file:** `api/index.js`. Put all other server code in `server/` or `shared/`, never in `api/`, because Vercel builds a separate function for every file in `api/`.
- **No in-memory state on the server.** Every request reads from and writes to Redis. Functions can restart at any time. (`scripts/memory-redis.js` is a stand-in for tests and local dev only; never import it from `api/` or `server/`.)
- **No timers on the server** (`setTimeout`, `setInterval`). Phase changes happen in `tick()` during `GET /api/host/state`.
- **Only `tick()` changes the phase,** and only under the Redis lock.
- **Never send the correct answer** to players before the `reveal` phase. Check this in tests. Statistics (`quiz:stats`, reports) are admin-only, and a question's record is written at its reveal.
- **Admin endpoints check the session** (`checkAdmin` in `server/routes.js`). A new admin route must call it.
- **Use the server's time** for deadlines and scoring. Clients only display time using the `serverNow` offset.
- **Render all user and question text as text.** Never use `dangerouslySetInnerHTML`.
- **Keep `server/game.js` pure** (no I/O) so it stays easy to test.
- Keep player polls to one Redis command (`MGET`). Check the request count when adding features, because the free Redis tier is the main limit.
- Don't commit `.env.local` or any secret.

## Style

- Small components in `src/player`, `src/host`, and `src/components`.
- User-facing text: short, plain English, sentence case.
- No decorative icons or emoji, except the reaction screens (🔥, 🤦, 😴) and the crown on the podium.
- Use the Knowlers palette (`night-*`, `leaf-*` in `src/index.css`) and the shared looks in `src/host/buttons.js`. Stage components use `cqw`/`cqh` units, not `vw`.

## Before you finish a task

- [ ] `npm test` and `npm run lint` pass.
- [ ] The phase's "Done when" condition in PLAN.md is met.
- [ ] Any change to an endpoint or a Redis key is reflected in API.md or ARCHITECTURE.md.

# Deployment (Vercel)

## 1. Accounts

- A Vercel account (the free Hobby plan is enough for a class; see the limits in [ARCHITECTURE.md](ARCHITECTURE.md#expected-usage-and-free-tier-limits)).
- The code in a GitHub repository, so every push deploys automatically.

## 2. Create the project

1. In Vercel, click **Add New → Project** and import the GitHub repository.
2. Framework preset: **Vite**. Build command `npm run build`, output directory `dist`.
3. Deploy once. The page loads, but the API fails until Redis is connected.

## 3. Add Redis

1. In the project, open **Storage** (or the **Marketplace**) and add **Upstash for Redis**. Choose the free plan and a region close to the class (for example, Europe for Morocco).
2. Connect it to the project for **Production**, **Preview**, and **Development**.
3. Vercel adds these environment variables automatically ([Upstash docs](https://upstash.com/docs/redis/howto/vercelintegration)):
   - `KV_REST_API_URL`
   - `KV_REST_API_TOKEN`
   - `KV_REST_API_READ_ONLY_TOKEN`, `KV_URL`, `REDIS_URL` (not used by this app)

`server/store.js` creates the client with `Redis.fromEnv()` from `@upstash/redis`, which reads `KV_REST_API_URL` and `KV_REST_API_TOKEN`.

## 4. Environment variables

| Name | Required | Example | Purpose |
|---|---|---|---|
| `ADMIN_EMAIL` | yes | `teacher@school.org` | The admin's sign-in email (not case-sensitive) |
| `ADMIN_PASSWORD` | yes | a long random phrase | The admin's password. Protects `/host` and every admin endpoint |
| `SESSION_SECRET` | no | 32+ random characters | Extra key for signing sessions. Change it to sign everyone out |
| `KV_REST_API_URL` | yes (auto) | `https://…upstash.io` | Redis address |
| `KV_REST_API_TOKEN` | yes (auto) | | Redis token |
| `QUIZ_KEY_PREFIX` | no | `quiz` | Change it to run two separate games on one Redis database |

Add `ADMIN_EMAIL` and `ADMIN_PASSWORD` (and optionally `SESSION_SECRET`) in **Settings → Environment Variables**, then redeploy. Changing any of them signs the admin out.

## 5. Local development

```bash
npm install
npm i -g vercel            # Vercel CLI
vercel link                # connect this folder to the project
vercel env pull .env.local # download the variables (never commit this file)
vercel dev                 # runs the React app and the function at http://localhost:3000
```

To test with a phone on the same Wi-Fi, open `http://<laptop-ip>:3000`.

**Without the Vercel CLI:** `npm run dev:local` serves the app and the API at `http://localhost:3000`. It uses Upstash if `.env.local` has the `KV_*` variables, and an in-memory Redis otherwise (data resets when it stops). Without `ADMIN_EMAIL` and `ADMIN_PASSWORD` the sign-in is `admin@example.com` / `dev`. Open the dashboard at the laptop's Wi-Fi address (the script prints it) so the QR code works for phones.

## 6. Deploy

- Push to `main` → production deploy.
- Or run `vercel --prod` from the project folder.

**Give students the production address** (for example `https://python-quiz.vercel.app`). Preview deployment URLs can ask for a Vercel login because of Deployment Protection, and the QR code uses whatever address the dashboard is open on.

Optional: add a short custom domain in **Settings → Domains** so the address on the screen is easy to type.

## 7. Before each class

- [ ] Open `https://<your-app>/host`, sign in with your email and password, and check (Stage tab) that the QR code shows the production address.
- [ ] Pick the quiz in **Quizzes** (**Play next**). For Quiz 2, choose **with imports** or **without imports** depending on whether you reached section 7.
- [ ] Scan the QR code with your own phone, join, accept yourself, and play one question.
- [ ] Click **New game**, then **Remove all players** (Players tab) to start clean.
- [ ] On the projector, use **Present** (`P`) in this tab, or **New window** for a second screen.
- [ ] Keep the dashboard tab open and the laptop awake during the game (its polling moves the game forward).
- [ ] Check usage in the Vercel and Upstash dashboards once a month.

## 8. Troubleshooting

| Problem | Fix |
|---|---|
| Phones show "Not Found" or a login page | They opened a preview URL. Use the production domain. |
| Sign-in says "Wrong email or password." | Check `ADMIN_EMAIL` and `ADMIN_PASSWORD` in Vercel and redeploy after changing them. |
| Sign-in says "Too many wrong attempts." | 10 failed sign-ins from one network in 15 minutes. Wait 15 minutes. |
| "Your session has ended. Sign in again." | Sessions last 12 hours, and end when the email, password, or `SESSION_SECRET` changes. |
| The game stops moving | The dashboard tab was closed or the laptop slept. Reopen `/host`; the game continues. |
| API errors mentioning Redis | The Upstash integration isn't connected to this environment, or the free monthly limit was reached. |
| Timer looks different on two phones | Reload the page; the clock offset is measured again. |

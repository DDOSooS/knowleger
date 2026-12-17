# UI specification

Two React apps in one build, both named **Knowlers**: the **player app** at `/` (phones) and the **admin web app** at `/host` (laptop; its stage is shown on the projector). Styling is Tailwind CSS only.

## Design system

Dark teal surfaces with green accents, white and dark pill buttons, rounded cards, and circle avatars.

| Token | Value |
|---|---|
| Palette | Defined in `@theme` in `src/index.css`. `night` (teal greys): `night-950` `#05141a` page, `night-900` sidebar, `night-850` cards, `night-800` fields and chips, `night-700` lines and empty rings, `night-300` secondary text. `leaf` (green): `leaf-400` `#52dd8c` accent, `leaf-300` accent text, `leaf-200` on green, `leaf-500` to `leaf-800` for gradients |
| Text | `text-white`; secondary `text-night-300` |
| Accent | `leaf-400`: main buttons (dark text), timers, the selected quiz, correct answers, "(me)" rows. Warnings use `amber-300`; wrong answers and destructive actions use `rose` |
| Buttons | Pills (`rounded-full`): primary `bg-leaf-400 text-night-950`, light `bg-white text-night-950`, secondary `bg-night-800` |
| Places | 1st green `leaf-400`, 2nd silver `slate-200`, 3rd bronze `orange-300`, as round badges with dark text |
| KPI rings | Small SVG rings: green from 70%, amber from 40%, otherwise red; an empty ring when there is nothing to count |
| Answer colors | A `bg-rose-500`, B `bg-blue-600`, C `bg-amber-500`, D `bg-emerald-600`, always with the letter in a dark badge |
| Code | `font-mono` on `bg-black/40`, rounded, with a thin `ring-white/10` |
| Radius | `rounded-full` buttons, chips, and avatars; `rounded-3xl` cards; `rounded-[2rem]` phone cards |
| Font | System UI stack; numbers use `tabular-nums` |
| Logo | Two linked green rings and "Knowlers" (`src/components/Logo.jsx`); the same rings are the favicon |
| Stage sizes | The stage is a size container (`[container-type:size]`) and uses `cqw`/`cqh` units (for example `text-[2.8cqw]`), so the same component fills the projector in Present mode and fits a preview card on the live page |
| Motion | `animate-pop`, `animate-bruh`, `animate-snooze`, `animate-rise`, `animate-slide-in`, `animate-fade-up`, defined in `@theme` in `src/index.css`; respect `prefers-reduced-motion` |

No decorative icons. Emoji appear only on the reaction screens and the crown on the podium.

## Player app (phone)

The top bar shows the Knowlers rings and the player's name, then pills with `Question n/total` (during a game) and `score pts`.

| # | Screen | Shown when | Content |
|---|---|---|---|
| P1 | Join | No saved `pid`, or `me` is `null` | The Knowlers logo; a green card "Accelerated Python Fundamentals Lab", "Welcome!", "Ready to level up your mind?"; a pill nickname field (max 20); a white **Join the game** pill; inline error |
| P2 | Waiting for approval | `me.status = pending` | A card with a pulsing green dot, "Waiting for the host to let you in…" |
| P3 | Not accepted | `me.status = rejected` | "The host didn't accept this name." **Try another name** clears the `pid` and returns to P1 |
| P4 | Lobby | Accepted, phase `lobby` | The player's avatar in a green ring, "You're in, Amina!", "Look at the big screen." |
| P5 | Get ready | Phase `get_ready` | "Get ready! The first question is coming…" and a countdown ring (5…1) |
| P6 | Question | Phase `question` | Section chip, countdown pill (green, red under 10 s), progress bar, question, code block, 4 big answer buttons. After a tap, the chosen button gets a white ring, the others dim but can still be tapped to change the answer, and "Answer saved. Tap another one to change it." appears in green. Nothing says whether the answer is right until the reveal. When the time is up, the buttons lock: "Time's up. Wait for the answer…" |
| P7 | Reaction | Phase `reveal` | Full-screen color and emoji (below), title, a random caption, then "Correct answer: B. 55 · You are 6th." |
| P8 | Top 3 | Phase `top3` | The top 3 as a list (avatar, name, score, place circle; own row green with "(me)"), then "You are 7th with 2,140 points." and a "Next: question 4 of 15" pill |
| P9 | Final | Phase `podium` | "Champion!" / "On the podium!" / "You finished 7th", score and place; a podium of circle avatars (1st larger, in a green ring; silver and bronze rings) with place badges and scores; the top 3 list; confetti for the top 3 |

### Reaction screens (P7)

| Result | Background | Emoji and motion | Title | Captions (one picked at random) |
|---|---|---|---|---|
| Correct | green gradient `from-leaf-600 to-leaf-800` | 🔥 pop | "Correct! +940" | "Python wizard." · "Clean. Very clean." · "Easy money." · "Nailed it." |
| Wrong | `bg-rose-800` | 🤦 drops in and shakes | "Bruh." | "Bruh… really?" · "Bruh moment." · "That was not it, chief." · "Python is disappointed." |
| No answer | `bg-night-700` | 😴 floats | "Too slow, bruh" | "The clock beat you this time." · "40 seconds… and nothing?" · "Wake up, the next one is coming." |

## Admin web app (`/host`)

A web app with a sidebar and pages. It drives the game: its poll (`GET /api/host/state` every second) is what moves the game forward, so keep one dashboard tab open during a game.

### Sign in

Email and password (`ADMIN_EMAIL`, `ADMIN_PASSWORD` on the server). Left: a green panel with the logo and "Live quizzes for your class, with the results that matter." (hidden on small screens). Right: **Email**, **Password**, **Sign in**. Errors: "Wrong email or password.", "Too many attempts…", or a setup message. The session token is kept in `localStorage` for 12 hours; when it ends, the app returns here with "Your session has ended. Sign in again."

### Layout

```
┌──────────────┬───────────────────────────────────────────────────────────┐
│ Knowlers     │  [LIVE] Question 3 of 15                [Present] [New game] [End timer] │
│              │  Quiz 1: Python basics                    Auto-accept  Auto-advance     │
│ Menu         │  (Built-in) (15 questions) (40 s per question) (Started 10:02)           │
│ ▌Live overview│  ┌ 2 players are waiting to join.            [Accept all]  Review ┐     │
│  Quizzes     │  ├ Question 3 of 15 ███████░░░░░   12 of 27 answered · 18 s left ┤     │
│  Reports     │  ├ Accuracy ◔ 62% │ Participation ◕ 91% │ Answers │ Avg time │ Players ┤ │
│  Dev tools   │  Stage | Players 27 | Questions 2                                         │
│              │  ┌───────────────────────────────────────────────┐                        │
│ ┌──────────┐ │  │  stage preview (what the projector shows)     │                        │
│ │ Game card│ │  └───────────────────────────────────────────────┘                        │
│ │ Present  │ │                                                                          │
│ └──────────┘ │                                                                          │
│ AD admin@…   │                                                                          │
└──────────────┴───────────────────────────────────────────────────────────┘
```

- **Sidebar:** the logo; the menu (**Live overview** with a "Live" badge during a game or the pending count in the lobby, **Quizzes**, **Reports**, **Dev tools**); a green game card (phase, quiz title, player and waiting counts, **Present**, **New window**); the signed-in email and **Sign out**.
- **Keyboard:** right arrow or space = the main action (Start the quiz, End timer, Show top 3 / Show results, Next question); `P` = Present; Escape leaves Present. Not while typing or while the quiz editor is open.
- **Present** shows the stage full screen in this tab (for a mirrored projector), with the main action and **Exit** on hover. **New window** opens `/host/stage`, the stage alone, for a second screen: the dashboard tab sends it every update (`BroadcastChannel`, no extra requests), and it polls by itself if the dashboard is closed. In that window, right arrow or space moves on and `F` toggles full screen.

### Pages

| # | Page | Content |
|---|---|---|
| A1 | Live overview `/host` | Header: a status badge (**Live** in red, **Lobby**, or **Completed** in green), the phase, the quiz title, chips (Built-in or Your quiz, question count, timer, start time; **Change quiz** in the lobby), and the actions (**Present**, **New game**, then the main action, or **Play again** on the podium), with the **Auto-accept** and **Auto-advance** switches. An amber banner when players are waiting (**Accept all**, **Review** opens the Players tab). During a game: a progress strip (questions done; during a question, how many answered and the seconds left) and the KPI band. In the lobby: three steps (scan, accept, start) and a link to the last game's report. Tabs: **Stage** (live preview of the projector), **Players** (waiting room, then the player matrix), **Questions** (question statistics, newest first) |
| A2 | Quizzes `/host/quizzes` | Filter (All, Yours, Built-in), **Import .json** (goes to Dev tools), **New quiz**. A card per quiz: question count, timer, Built-in or Yours, title, and its history from the reports ("Played 3 times · 64% accuracy · last 17 Dec 2026, 10:02"). The selected quiz is a green card ("Selected for the next game" or "Playing now"); the others have **Play next** (lobby only). **Edit** and **Delete** (library only, Delete asks first) and **Duplicate** |
| A3 | Quiz editor | Full screen over the app (New quiz, Edit quiz, Duplicate quiz): title, seconds per question, then a card per question with section, question, code (monospace), four answers each with a radio for the correct one, **Move up**, **Move down**, **Delete**; **Add question** (up to 50); **Save quiz** and **Cancel** (asks first if there are unsaved changes; Escape too). Problems are listed after the first save attempt and update as you type. A warning says the answers are visible on this screen |
| A4 | Reports `/host/reports` | KPI band across games (games played, players, average accuracy, average participation, average answer time), then a table of finished games, newest first: quiz, date, players, accuracy ring, average score, winner. A row opens its report |
| A5 | Report `/host/reports/<id>` | **Completed** badge, quiz title, chips (date, length, questions played, timer), **Download CSV**, **Delete**. The KPI band, the top 3 as cards (1st green), and tabs **Players** (player matrix) and **Questions** (question statistics) |
| A6 | Dev tools `/host/dev` | **Import questions**: choose a `.json` file, validated in the browser first (error list, or a preview that says which quizzes will be renamed or replaced), then **Import**. **Export a quiz**: pick a quiz, **Download .json**. **Download a template** |

### Statistics

| Part | Content |
|---|---|
| KPI band | One strip of five: **Accuracy** (ring), **Participation** (ring), **Answers** ("of 81 expected · 3 of 15 questions"), **Avg answer time**, **Players** (with the waiting count). Accuracy = correct ÷ answers expected; participation = answers given ÷ answers expected; a player who joined late is only expected from their first question |
| Player matrix | Search, sort (Place, Name, Accuracy). Columns: place badge, avatar and name, points, correct (`7/9`), accuracy (colored), average time, then one column per question played with its accuracy in the header. Cells: green ✓ correct, red ✕ wrong, grey – no answer, · joined later; each has a tooltip and a label with the answer letter, time, and points. On the live page, **Remove** per row |
| Question statistics | Optional callouts for the hardest and easiest question. A card per question: "Question 3 of 15" chip, section, average time and answer count; the question and code; per answer, a bar (green for the correct answer, red for the others) and "5 answers · 25%"; a **Statistics** panel with Correct, Incorrect, No answer, and Accuracy with a ring |
| CSV | One row per player: place, name, points, correct, answered, asked, accuracy, average time, then each question ("B correct", "A wrong", "no answer"). UTF-8 with BOM for Excel; cells that start like a formula are prefixed with `'` |

The statistics for a question appear at its reveal, so the dashboard never shows the answers before the players see them.

### Stage (projected)

The stage is display-only (no buttons); the dashboard, Present mode, and the stage window all render `src/host/stage/Stage.jsx`.

| # | Phase | Content |
|---|---|---|
| H1 | `lobby` | Left: a card with the QR code for `window.location.origin` on white and the join address in green. Right: "Knowlers · quiz title", "Scan to join the quiz", a green "27 players joined" pill and "10 questions · 40 s each", accepted players as avatar chips that pop in |
| H4 | `get_ready` | "Question 1 of 15 · 40 s each", "Get ready!", and a 5…1 countdown ring |
| H5 | `question` | A green "Question 3 of 15" chip, the section chip, a "12 / 27 answered" chip, a "Time left" box with the big timer, progress bar, question, code block, 2×2 answer grid |
| H6 | `reveal` | Same layout; "Time's up"; wrong answers fade, the correct one gets a white ring, each option shows its count and a bar for its share of answers |
| H7 | `top3` | "After question 3 of 15", "Top 3", "Next: question 4" (with the countdown when auto-advance is on), then rows that slide in: place circle (green, silver, bronze), avatar, name, score, and a score bar relative to the leader |
| H8 | `podium` | Quiz title, "Final results", then three plinths (2nd, 1st, 3rd; 1st is a taller green block with a crown) that rise in order 3rd → 2nd → 1st, circle avatars in colored rings, names and scores; confetti after 1st appears; "27 players · 15 questions"; places 4 to 10 in rows below |

## Components

| Component | Used in | Notes |
|---|---|---|
| `Logo`, `LogoMark` | Everywhere | The two green rings and the name |
| `QrCode` | H1 | `qrcode` package → SVG; high contrast, quiet zone |
| `Countdown`, `CountdownRing` | P5, P6, H4, H5 | Use `useServerClock` so every screen shows the same second |
| `OptionButton` / `OptionTile` | P6, H5, H6 | Color, letter badge, optional monospace text, count bar |
| `Leaderboard` | P8, P9, H7 | Phone list with "(me)" row; the stage variant is the H7 rows |
| `Podium` | H8 | Plinths with staggered `animate-rise` (`animationDelay`) |
| `Avatar` | Everywhere | Initials on a light gradient; the same name always gets the same colors |
| `Confetti` | P9, H8 | Canvas, no library, stops after 7 to 9 s; `contained` keeps it inside the stage preview |
| `Sidebar`, `SignIn`, `PresentOverlay`, `StageWindow` | Admin app | Frame, sign-in, Present mode, `/host/stage` |
| `KpiBand`, `Ring`, `PlayerMatrix`, `QuestionStats` | A1, A4, A5 | Statistics (`src/host/stats/`), KPIs from `shared/kpis.js` |
| `WaitingRoom` | A1 Players tab | Accept, Reject, Accept all, rejected players collapsed |
| `QuizEditor`, `QuestionCard` | A3 | Quiz editor |
| `DevTools` | A6 | File input, preview, error list, export, template |

## Accessibility

- Answer buttons show a letter, not only a color, for color-blind students. Matrix cells use ✓ ✕ – as well as color, with labels for screen readers.
- Tap targets are at least 56 px tall on phones.
- Contrast: white text on the answer colors and dark text on green, white, and amber.
- Tabs use `role="tablist"`, `role="tab"`, and `aria-selected`; the current page in the sidebar has `aria-current="page"`.
- All animations are disabled with `motion-reduce:animate-none`.

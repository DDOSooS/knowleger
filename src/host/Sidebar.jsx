import Logo from "../components/Logo.jsx";
import Link from "./Link.jsx";
import { formatNumber, initials } from "../lib/format.js";
import { isLive, phaseLabel } from "./phase.js";
import { LIGHT } from "./buttons.js";

const NAV = [
  { to: "/host", label: "Live overview" },
  { to: "/host/quizzes", label: "Quizzes" },
  { to: "/host/reports", label: "Reports" },
  { to: "/host/dev", label: "Dev tools" },
];

function active(path, to) {
  return to === "/host" ? path === "/host" : path === to || path.startsWith(`${to}/`);
}

export default function Sidebar({ path, view, email, onPresent, onOpenWindow, onSignOut }) {
  const live = isLive(view);
  const pending = view.players.pending.length;
  return (
    <div className="w-64 shrink-0 border-r border-white/5 bg-night-900">
      <aside className="sticky top-0 flex h-dvh flex-col px-4 py-5">
        <Link to="/host" className="px-2" aria-label="Knowlers home">
          <Logo />
        </Link>

        <nav className="mt-8" aria-label="Dashboard">
          <p className="px-3 text-xs font-bold text-night-300">Menu</p>
          <ul className="mt-2 space-y-1">
            {NAV.map((item) => {
              const on = active(path, item.to);
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    aria-current={on ? "page" : undefined}
                    className={`flex items-center gap-2 rounded-2xl px-3 py-2.5 text-sm font-bold transition motion-reduce:transition-none ${on ? "bg-night-700 text-white" : "text-night-300 hover:bg-night-800 hover:text-white"}`}
                  >
                    <span className={`h-5 w-1 rounded-full ${on ? "bg-leaf-400" : "bg-transparent"}`} aria-hidden="true" />
                    {item.label}
                    {item.to === "/host" && live && (
                      <span className="ml-auto flex items-center gap-1.5 rounded-full bg-leaf-400/15 px-2 py-0.5 text-[11px] text-leaf-300">
                        <span className="size-1.5 animate-pulse rounded-full bg-leaf-400 motion-reduce:animate-none" aria-hidden="true" />
                        Live
                      </span>
                    )}
                    {item.to === "/host" && !live && pending > 0 && (
                      <span className="ml-auto rounded-full bg-amber-300 px-2 text-[11px] text-night-950 tabular-nums">{pending}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <section className="mt-auto rounded-3xl bg-linear-to-br from-leaf-600 to-leaf-800 p-4 shadow-lg shadow-black/20" aria-label="Game">
          <p className="text-xs font-bold text-leaf-200">{phaseLabel(view)}</p>
          <p className="mt-1 line-clamp-2 text-sm leading-snug font-extrabold">{view.quizTitle}</p>
          <p className="mt-2 text-xs font-semibold text-leaf-200/80 tabular-nums">
            {formatNumber(view.playerCount)} {view.playerCount === 1 ? "player" : "players"}
            {pending > 0 && ` · ${pending} waiting`}
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" className={`${LIGHT} min-h-9 flex-1 px-3`} onClick={onPresent} title="Show the stage full screen (P)">
              Present
            </button>
            <button
              type="button"
              className="min-h-9 shrink-0 rounded-full bg-night-950/30 px-3 text-xs font-bold whitespace-nowrap hover:bg-night-950/50"
              onClick={onOpenWindow}
              title="Open the stage in a new window, for a second screen"
            >
              New window
            </button>
          </div>
        </section>

        <div className="mt-4 flex items-center gap-2.5 px-1">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-leaf-200 text-xs font-black text-night-950" aria-hidden="true">
            {initials(email.split("@")[0] || "A")}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-xs font-bold" title={email}>
              {email}
            </p>
            <button type="button" className="text-xs font-semibold text-night-300 hover:text-white hover:underline" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

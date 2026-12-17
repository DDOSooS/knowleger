import Avatar from "../components/Avatar.jsx";
import Switch from "../components/Switch.jsx";
import { LINK, PANEL, PRIMARY, SECONDARY } from "./buttons.js";

// H2: pending players, newest first, with Accept and Reject.
export default function WaitingRoom({ view, act }) {
  const { pending, rejected } = view.players;
  return (
    <section className={`${PANEL} p-4`} aria-labelledby="waiting-room">
      <div className="flex items-center gap-2">
        <h2 id="waiting-room" className="font-extrabold">
          Waiting room
        </h2>
        <span
          className={`rounded-full px-2 text-xs font-bold tabular-nums ${pending.length > 0 ? "bg-amber-300 text-slate-950" : "bg-night-700 text-night-300"}`}
          aria-label={`${pending.length} waiting`}
        >
          {pending.length}
        </span>
        <div className="ml-auto">
          <Switch label="Auto-accept" checked={view.autoAccept} onChange={(value) => act("auto_accept", { value })} />
        </div>
      </div>

      {pending.length === 0 ? (
        <p className="mt-2 text-sm text-night-300">No one is waiting.</p>
      ) : (
        <>
          <button type="button" className={`${PRIMARY} mt-3 w-full`} onClick={() => act("accept_all")}>
            Accept all ({pending.length})
          </button>
          <ul className="mt-3 max-h-[40vh] space-y-1.5 overflow-y-auto">
            {pending.map((p) => (
              <li key={p.pid} className="flex animate-fade-up items-center gap-2 rounded-xl bg-night-800 p-1.5 motion-reduce:animate-none">
                <Avatar name={p.name} className="size-8 rounded-full text-xs" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}</span>
                <button type="button" className={`${PRIMARY} min-h-8 px-3`} onClick={() => act("accept", { pid: p.pid })}>
                  Accept
                </button>
                <button type="button" className={`${SECONDARY} min-h-8 px-3`} onClick={() => act("reject", { pid: p.pid })}>
                  Reject
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {rejected.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-semibold text-night-300">Rejected ({rejected.length})</summary>
          <ul className="mt-2 space-y-1.5">
            {rejected.map((p) => (
              <li key={p.pid} className="flex items-center gap-2 rounded-xl bg-night-800 py-1 pr-1 pl-3">
                <span className="min-w-0 flex-1 truncate text-sm text-night-300">{p.name}</span>
                <button type="button" className={LINK} onClick={() => act("accept", { pid: p.pid })}>
                  Accept
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

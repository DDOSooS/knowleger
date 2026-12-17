import Avatar from "../components/Avatar.jsx";
import CountdownRing from "../components/CountdownRing.jsx";
import Screen from "./Screen.jsx";

const CARD = "w-full max-w-sm rounded-[2rem] bg-night-850 p-6 ring-1 ring-white/5";

// P2
export function PendingScreen({ name }) {
  return (
    <Screen>
      <div className={CARD}>
        <span className="relative mx-auto flex size-5" aria-hidden="true">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-leaf-400 opacity-75 motion-reduce:animate-none" />
          <span className="relative inline-flex size-5 rounded-full bg-leaf-400" />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold">Waiting for the host to let you in…</h1>
        <p className="mt-2 text-night-300">You joined as {name}.</p>
      </div>
    </Screen>
  );
}

// P3
export function RejectedScreen({ onRetry }) {
  return (
    <Screen>
      <div className={CARD}>
        <h1 className="text-2xl font-extrabold">The host didn't accept this name.</h1>
        <button type="button" onClick={onRetry} className="mt-6 min-h-14 w-full rounded-full bg-white text-xl font-extrabold text-night-950 active:scale-[0.98]">
          Try another name
        </button>
      </div>
    </Screen>
  );
}

// P4
export function LobbyScreen({ name }) {
  return (
    <Screen>
      <Avatar name={name} className="size-24 animate-pop rounded-full text-3xl ring-4 ring-leaf-400 ring-offset-4 ring-offset-night-950 motion-reduce:animate-none" />
      <h1 className="animate-fade-up text-3xl font-black motion-reduce:animate-none">You're in, {name}!</h1>
      <p className="rounded-full bg-leaf-400/15 px-5 py-2 text-lg font-semibold text-leaf-300">Look at the big screen.</p>
    </Screen>
  );
}

// P5
export function GetReadyScreen({ phaseEndsAt }) {
  return (
    <Screen>
      <h1 className="text-3xl font-black">Get ready!</h1>
      <p className="text-xl text-night-300">The first question is coming…</p>
      <CountdownRing endsAt={phaseEndsAt} totalMs={5000} className="size-52" textClass="text-7xl" />
    </Screen>
  );
}

// Accepted during a question: plays from the next one.
export function LateJoinScreen({ name }) {
  return (
    <Screen>
      <div className={CARD}>
        <h1 className="text-3xl font-black">You're in, {name}!</h1>
        <p className="mt-2 text-xl text-night-300">You'll play from the next question.</p>
      </div>
    </Screen>
  );
}

export function ConnectingScreen() {
  return (
    <Screen>
      <p className="text-xl text-night-300">Connecting…</p>
    </Screen>
  );
}

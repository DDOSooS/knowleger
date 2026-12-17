import { useState } from "react";
import Logo from "../components/Logo.jsx";
import { request } from "../lib/api.js";
import Screen from "./Screen.jsx";

// P1
export default function JoinScreen({ onJoined }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Type a nickname.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      onJoined(await request("join", { method: "POST", body: { name } }));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Logo size="text-xl" />
      <div className="w-full max-w-sm">
        <div className="relative overflow-hidden rounded-[2rem] bg-linear-to-br from-leaf-500 to-leaf-800 p-6 text-left shadow-xl">
          <div className="absolute -top-10 -right-10 size-36 rounded-full border-[1.25rem] border-white/10" aria-hidden="true" />
          <p className="text-sm font-bold text-leaf-200">Accelerated Python Fundamentals Lab</p>
          <h1 className="mt-2 text-4xl font-black">Welcome!</h1>
          <p className="mt-1 text-lg font-semibold text-leaf-200">Ready to level up your mind?</p>
        </div>
        <form onSubmit={submit} className="mt-6 space-y-3" noValidate>
          <label htmlFor="nickname" className="sr-only">
            Nickname
          </label>
          <input
            id="nickname"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={20}
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="go"
            placeholder="Your nickname"
            aria-invalid={Boolean(error)}
            aria-describedby="join-error"
            className="min-h-14 w-full rounded-full bg-night-800 px-5 text-center text-xl font-bold text-white ring-1 ring-white/10 outline-none placeholder:text-night-300 focus:ring-2 focus:ring-leaf-400"
          />
          <button
            type="submit"
            disabled={busy}
            className="min-h-14 w-full rounded-full bg-white text-xl font-extrabold text-night-950 transition active:scale-[0.98] disabled:opacity-60 motion-reduce:transition-none"
          >
            {busy ? "Joining…" : "Join the game"}
          </button>
          <p id="join-error" role="alert" className="min-h-6 text-base font-semibold text-rose-300">
            {error}
          </p>
        </form>
      </div>
    </Screen>
  );
}

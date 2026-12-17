import { useState } from "react";
import Logo from "../components/Logo.jsx";
import { request } from "../lib/api.js";
import { FIELD, PRIMARY } from "./buttons.js";

// Admin sign-in with email and password (ADMIN_EMAIL, ADMIN_PASSWORD on the server).
export default function SignIn({ initialError = "", onSignedIn }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const session = await request("auth/login", { method: "POST", body: { email, password } });
      onSignedIn({ token: session.token, email: session.email, expiresAt: session.expiresAt });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh bg-night-950 text-white lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-linear-to-br from-leaf-500 via-leaf-700 to-night-900 p-12 lg:flex lg:flex-col" aria-hidden="true">
        <Logo size="text-2xl" />
        <div className="mt-auto max-w-md">
          <p className="text-4xl leading-tight font-black">Live quizzes for your class, with the results that matter.</p>
          <p className="mt-4 text-lg text-leaf-200">Students join from their phones. You see every answer, every player, and every question.</p>
        </div>
        <div className="absolute -right-24 -bottom-24 size-96 rounded-full border-[3rem] border-white/10" />
        <div className="absolute -right-4 bottom-40 size-40 rounded-full border-[1.5rem] border-leaf-200/20" />
      </section>

      <main className="grid place-items-center px-6 py-12">
        <form onSubmit={submit} className="w-full max-w-sm">
          <div className="lg:hidden">
            <Logo size="text-2xl" />
          </div>
          <h1 className="mt-8 text-3xl font-black lg:mt-0">Sign in</h1>
          <p className="mt-1 text-night-300">Admin dashboard</p>

          <label htmlFor="email" className="mt-8 block text-sm font-bold text-night-200">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            autoFocus
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={`${FIELD} mt-1.5 min-h-12 rounded-2xl px-4 text-base`}
          />
          <label htmlFor="password" className="mt-4 block text-sm font-bold text-night-200">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${FIELD} mt-1.5 min-h-12 rounded-2xl px-4 text-base`}
          />
          <button type="submit" disabled={busy || !email || !password} className={`${PRIMARY} mt-6 min-h-12 w-full text-base`}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
          <p role="alert" className="mt-4 min-h-6 text-sm font-semibold text-rose-300">
            {error}
          </p>
        </form>
      </main>
    </div>
  );
}

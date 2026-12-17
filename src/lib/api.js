// Fetch helpers, polling, and the server clock.
import { useCallback, useEffect, useRef, useState } from "react";

// ------------------------------------------------------------------ server clock
// Every response carries serverNow. offset = serverNow − local time, measured at the
// middle of the request; the sample with the lowest round trip of the last 10 wins.
const samples = [];
let offset = 0;

function sampleClock(serverNow, sentAt, receivedAt) {
  samples.push({ rtt: receivedAt - sentAt, offset: serverNow - (sentAt + receivedAt) / 2 });
  if (samples.length > 10) samples.shift();
  offset = samples.reduce((best, s) => (s.rtt < best.rtt ? s : best)).offset;
}

export function serverTime() {
  return Date.now() + offset;
}

// Re-renders every `stepMs` while active and returns the server's current time.
export function useServerClock(active = true, stepMs = 250) {
  const [now, setNow] = useState(serverTime);
  useEffect(() => {
    if (!active) return undefined;
    const id = setInterval(() => setNow(serverTime()), stepMs);
    return () => clearInterval(id);
  }, [active, stepMs]);
  return now;
}

// ------------------------------------------------------------------ requests

export class ApiError extends Error {
  constructor(message, code, status, data) {
    super(message);
    this.code = code;
    this.status = status;
    this.data = data;
  }
}

/**
 * request("state?pid=…") or request("join", { method: "POST", body: { name } }).
 * `token` (the admin session) adds the admin header; `raw` sends `body` as is.
 */
export async function request(path, { method = "GET", body, token, headers = {}, raw = false } = {}) {
  const init = { method, headers: { ...headers }, cache: "no-store" };
  if (token) init.headers.authorization = `Bearer ${token}`;
  if (body !== undefined) {
    init.body = raw ? body : JSON.stringify(body);
    init.headers["content-type"] = "application/json";
  }

  const sentAt = Date.now();
  let res;
  try {
    res = await fetch(`/api/${path}`, init);
  } catch {
    throw new ApiError("Can't reach the server. Check your connection.", "network", 0, null);
  }
  const receivedAt = Date.now();
  const data = await res.json().catch(() => null);
  if (typeof data?.serverNow === "number") sampleClock(data.serverNow, sentAt, receivedAt);
  if (!res.ok || data === null) {
    throw new ApiError(data?.error ?? `The server answered ${res.status}. Try again.`, data?.code ?? "http_error", res.status, data);
  }
  return data;
}

// ------------------------------------------------------------------ polling

/**
 * Calls `fn` now and then `intervalMs` after each call finishes (never overlapping).
 * `null` stops polling. Polls right away when the page becomes visible again, so a
 * phone that was locked catches up at once. Returns a function that polls now.
 */
export function usePoll(fn, intervalMs) {
  const fnRef = useRef(fn);
  const pokeRef = useRef(() => {});
  useEffect(() => {
    fnRef.current = fn;
  });

  useEffect(() => {
    if (intervalMs === null || intervalMs === undefined) return undefined;
    let stopped = false;
    let running = false;
    let again = false;
    let timer = null;

    const run = async () => {
      if (stopped) return;
      if (running) {
        again = true;
        return;
      }
      running = true;
      clearTimeout(timer);
      try {
        await fnRef.current();
      } catch {
        // the next poll tries again
      }
      running = false;
      if (stopped) return;
      if (again) {
        again = false;
        run();
      } else {
        timer = setTimeout(run, intervalMs);
      }
    };
    const wake = () => {
      if (document.visibilityState === "visible") run();
    };

    pokeRef.current = run;
    run();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      pokeRef.current = () => {};
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, [intervalMs]);

  return useCallback(() => pokeRef.current(), []);
}

// ------------------------------------------------------------------ storage

function storage(area, key) {
  return {
    get() {
      try {
        return window[area].getItem(key) || "";
      } catch {
        return "";
      }
    },
    set(value) {
      try {
        window[area].setItem(key, value);
      } catch {
        // private mode: keep going without saving
      }
    },
    clear() {
      try {
        window[area].removeItem(key);
      } catch {
        // ignore
      }
    },
  };
}

export const savedPid = storage("localStorage", "quiz_pid");

// The admin session { token, email, expiresAt } from POST /api/auth/login. It lasts
// 12 hours, so the dashboard survives a reload or a closed tab during a class.
const sessionStore = storage("localStorage", "knowlers_admin_session");
export const savedSession = {
  get() {
    try {
      const session = JSON.parse(sessionStore.get() || "null");
      return session?.token && session.expiresAt > Date.now() ? session : null;
    } catch {
      return null;
    }
  },
  set(session) {
    sessionStore.set(JSON.stringify(session));
  },
  clear() {
    sessionStore.clear();
  },
};

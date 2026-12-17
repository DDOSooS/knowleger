import { useCallback, useEffect, useRef, useState } from "react";
import { request, savedSession, usePoll } from "../lib/api.js";
import { usePath } from "./router.js";
import SignIn from "./SignIn.jsx";
import Sidebar from "./Sidebar.jsx";
import QuizEditor from "./QuizEditor.jsx";
import PresentOverlay from "./PresentOverlay.jsx";
import StageWindow, { STAGE_CHANNEL } from "./StageWindow.jsx";
import LivePage from "./pages/LivePage.jsx";
import QuizzesPage from "./pages/QuizzesPage.jsx";
import ReportsPage from "./pages/ReportsPage.jsx";
import ReportPage from "./pages/ReportPage.jsx";
import DevPage from "./pages/DevPage.jsx";
import { primaryAction } from "./phase.js";

// The dashboard's poll is what moves the game forward (GET /api/host/state runs tick()).
const POLL_MS = 1000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function HostApp() {
  const path = usePath();
  if (path === "/host/stage") return <StageWindow />;
  return <Dashboard path={path} />;
}

function Dashboard({ path }) {
  const [session, setSession] = useState(savedSession.get);
  const [signInError, setSignInError] = useState("");

  const signOut = useCallback((message = "") => {
    savedSession.clear();
    setSession(null);
    setSignInError(message);
  }, []);

  useEffect(() => {
    document.title = "Knowlers · Dashboard";
  }, []);

  if (!session) {
    return (
      <SignIn
        initialError={signInError}
        onSignedIn={(next) => {
          savedSession.set(next);
          setSignInError("");
          setSession(next);
        }}
      />
    );
  }
  return <SignedIn key={session.token} path={path} session={session} signOut={signOut} />;
}

function SignedIn({ path, session, signOut }) {
  const { token } = session;
  const [view, setView] = useState(null);
  const [stats, setStats] = useState(null);
  const [notice, setNotice] = useState("");
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [present, setPresent] = useState(false);
  const [editor, setEditor] = useState(null); // quiz editor target, or null
  const statsVersion = useRef(-1);
  const channel = useRef(null);

  useEffect(() => {
    channel.current = new BroadcastChannel(STAGE_CHANNEL);
    return () => channel.current.close();
  }, []);

  // Every new state goes to the screen, and to any stage window.
  const receive = useCallback((next) => {
    if (next.stats !== undefined) {
      setStats(next.stats);
      statsVersion.current = next.statsVersion;
    }
    setView(next);
    channel.current?.postMessage({ type: "view", view: next });
  }, []);

  const expired = useCallback(() => signOut("Your session has ended. Sign in again."), [signOut]);

  const poll = usePoll(async () => {
    try {
      receive(await request(`host/state?sv=${statsVersion.current}`, { token }));
      setOffline(false);
    } catch (err) {
      if (err.status === 401) expired();
      else if (err.code !== "busy") setOffline(true);
    }
  }, POLL_MS);

  const act = useCallback(
    async (action, params = {}) => {
      setBusy(true);
      try {
        for (let attempt = 1; ; attempt++) {
          try {
            receive(await request("host/action", { method: "POST", token, body: { action, ...params } }));
            setNotice("");
            return true;
          } catch (err) {
            if (err.code === "busy" && attempt < 4) {
              await wait(300);
              continue;
            }
            if (err.status === 401) expired();
            else setNotice(err.message);
            return false;
          }
        }
      } finally {
        setBusy(false);
      }
    },
    [token, receive, expired],
  );

  // Keyboard: right arrow or space = the main action; P = Present; Escape leaves it.
  const latest = useRef({ view, busy, editor });
  useEffect(() => {
    latest.current = { view, busy, editor };
  });
  useEffect(() => {
    const onKey = (event) => {
      const { view: v, busy: b, editor: e } = latest.current;
      if (e || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (target.closest?.("input, textarea, select, [contenteditable='true']")) return;
      if (event.key === "ArrowRight" || (event.key === " " && !target.closest?.("button, summary, a"))) {
        const primary = primaryAction(v);
        event.preventDefault();
        if (primary && !primary.disabled && !b) act(primary.action);
      } else if (event.key === "p" || event.key === "P") {
        setPresent((on) => !on);
      } else if (event.key === "Escape") {
        setPresent(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act]);

  // Leaving browser full screen (Esc) also leaves Present mode.
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setPresent(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  if (!view) {
    return <p className="grid min-h-dvh place-items-center bg-night-950 text-lg text-night-300">{offline ? "Can't reach the server…" : "Loading…"}</p>;
  }

  const openWindow = () => window.open("/host/stage", "knowlers-stage", "popup,width=1280,height=720");
  const reportsKey = view.reportId ?? "none";

  let page;
  const reportMatch = path.match(/^\/host\/reports\/([a-z0-9]+)$/);
  if (path === "/host/quizzes") {
    page = <QuizzesPage view={view} token={token} act={act} onEdit={setEditor} onChanged={poll} reportsKey={reportsKey} />;
  } else if (reportMatch) {
    page = <ReportPage key={reportMatch[1]} id={reportMatch[1]} token={token} />;
  } else if (path === "/host/reports") {
    page = <ReportsPage token={token} reportsKey={reportsKey} />;
  } else if (path === "/host/dev") {
    page = <DevPage view={view} token={token} onChanged={poll} />;
  } else {
    page = <LivePage view={view} stats={stats} act={act} busy={busy} onPresent={() => setPresent(true)} />;
  }

  return (
    <div className="flex min-h-dvh bg-night-950 text-white">
      <Sidebar path={path} view={view} email={session.email} onPresent={() => setPresent(true)} onOpenWindow={openWindow} onSignOut={() => signOut()} />
      <div className="min-w-0 flex-1">
        {(offline || notice) && (
          <p role="status" className="sticky top-0 z-30 flex items-center justify-center gap-3 bg-amber-300 px-4 py-1.5 text-sm font-bold text-night-950">
            {offline ? "Can't reach the server. Retrying…" : notice}
            {notice && !offline && (
              <button type="button" className="underline" onClick={() => setNotice("")}>
                Dismiss
              </button>
            )}
          </p>
        )}
        <main>{page}</main>
      </div>
      {present && <PresentOverlay view={view} act={act} busy={busy} onExit={() => setPresent(false)} />}
      {editor && (
        <QuizEditor
          target={editor}
          token={token}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            poll();
          }}
        />
      )}
    </div>
  );
}

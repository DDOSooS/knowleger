import { useEffect, useRef, useState } from "react";
import { request, savedSession, usePoll } from "../lib/api.js";
import Logo from "../components/Logo.jsx";
import Stage from "./stage/Stage.jsx";
import { primaryAction } from "./phase.js";

export const STAGE_CHANNEL = "knowlers-stage";
const STALE_MS = 2500;

// /host/stage: the stage alone, for a second screen. The dashboard tab sends it
// every update (BroadcastChannel, no extra Redis command); if the dashboard is
// closed, this window polls by itself. Right arrow or space moves on; F toggles
// full screen.
export default function StageWindow() {
  const [view, setView] = useState(null);
  const [lastMessage, setLastMessage] = useState(0);
  const [now, setNow] = useState(0);
  const [session] = useState(savedSession.get);
  const viewRef = useRef(null);

  useEffect(() => {
    document.title = "Knowlers · Stage";
    const channel = new BroadcastChannel(STAGE_CHANNEL);
    channel.onmessage = (event) => {
      if (event.data?.type !== "view") return;
      setView(event.data.view);
      setLastMessage(Date.now());
    };
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      channel.close();
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    viewRef.current = view;
  });

  const stale = now - lastMessage > STALE_MS;
  usePoll(
    async () => {
      setView(await request("host/state", { token: session.token }));
    },
    stale && session ? 1000 : null,
  );

  useEffect(() => {
    const onKey = (event) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "f" || event.key === "F") {
        if (document.fullscreenElement) document.exitFullscreen?.();
        else document.documentElement.requestFullscreen?.().catch(() => {});
      } else if ((event.key === "ArrowRight" || event.key === " ") && session) {
        event.preventDefault();
        const primary = primaryAction(viewRef.current);
        if (primary && !primary.disabled) {
          request("host/action", { method: "POST", token: session.token, body: { action: primary.action } }).then(setView, () => {});
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session]);

  if (!view) {
    return (
      <div className="grid min-h-dvh place-items-center bg-night-950 p-8 text-center text-white">
        <div>
          <Logo size="text-3xl" />
          <p className="mt-4 text-night-300">{session ? "Connecting…" : "Sign in to the dashboard in another tab, then reopen this window."}</p>
        </div>
      </div>
    );
  }
  return <Stage view={view} className="h-dvh w-full" />;
}

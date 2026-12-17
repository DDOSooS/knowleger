import { useState } from "react";
import { request, savedPid, usePoll } from "../lib/api.js";
import TopBar from "./TopBar.jsx";
import JoinScreen from "./JoinScreen.jsx";
import { ConnectingScreen, GetReadyScreen, LateJoinScreen, LobbyScreen, PendingScreen, RejectedScreen } from "./WaitingScreens.jsx";
import QuestionScreen from "./QuestionScreen.jsx";
import ReactionScreen from "./ReactionScreen.jsx";
import Top3Screen from "./Top3Screen.jsx";
import FinalScreen from "./FinalScreen.jsx";

// Poll every 2 s while waiting, every 1 s during the game. On the podium, poll only
// every 15 s: enough to notice a new game without spending Redis commands.
const LOBBY_POLL_MS = 2000;
const GAME_POLL_MS = 1000;
const PODIUM_POLL_MS = 15_000;

export default function PlayerApp() {
  const [pid, setPid] = useState(savedPid.get);
  const [data, setData] = useState(null);
  const [joined, setJoined] = useState(null); // join response, shown until the first poll
  const [offline, setOffline] = useState(false);

  const me = data?.me ?? null;
  const phase = data?.phase;
  const interval = !pid
    ? null
    : phase === "podium"
      ? PODIUM_POLL_MS
      : me?.status === "accepted" && phase !== "lobby"
        ? GAME_POLL_MS
        : LOBBY_POLL_MS;

  const poll = usePoll(async () => {
    const asked = pid;
    try {
      const state = await request(`state?pid=${encodeURIComponent(asked)}`);
      if (savedPid.get() !== asked) return; // left in the meantime
      setOffline(false);
      if (!state.me) {
        // Removed by the host (or the game was reset): back to the Join screen.
        savedPid.clear();
        setPid("");
        setJoined(null);
      }
      setData(state);
    } catch (err) {
      setOffline(true);
      throw err;
    }
  }, interval);

  function onJoined(result) {
    savedPid.set(result.pid);
    setJoined(result);
    setData(null);
    setPid(result.pid);
  }

  function leave() {
    savedPid.clear();
    setPid("");
    setJoined(null);
    setData(null);
  }

  let screen;
  if (!pid) {
    screen = <JoinScreen onJoined={onJoined} />;
  } else if (!me) {
    if (!joined) screen = <ConnectingScreen />;
    else if (joined.status === "accepted") screen = <LobbyScreen name={joined.name} />;
    else screen = <PendingScreen name={joined.name} />;
  } else if (me.status === "pending") {
    screen = <PendingScreen name={me.name} />;
  } else if (me.status === "rejected") {
    screen = <RejectedScreen onRetry={leave} />;
  } else {
    const late = me.fromQ > data.q;
    switch (phase) {
      case "get_ready":
        screen = <GetReadyScreen phaseEndsAt={data.phaseEndsAt} />;
        break;
      case "question":
        screen = late ? (
          <LateJoinScreen name={me.name} />
        ) : (
          <QuestionScreen key={data.startedAt} state={data} pid={pid} onAnswered={poll} />
        );
        break;
      case "reveal":
        screen = late ? <LateJoinScreen name={me.name} /> : <ReactionScreen key={data.q} state={data} />;
        break;
      case "top3":
        screen = <Top3Screen state={data} />;
        break;
      case "podium":
        screen = <FinalScreen state={data} />;
        break;
      default:
        screen = <LobbyScreen name={me.name} />;
    }
  }

  const bar = me ?? (pid && joined ? { name: joined.name, score: 0 } : null);
  return (
    <div className="relative isolate mx-auto flex min-h-dvh max-w-xl flex-col">
      {offline && (
        <p role="status" className="bg-amber-300 px-4 py-1 text-center text-sm font-bold text-night-950">
          Reconnecting…
        </p>
      )}
      {bar && <TopBar me={bar} state={data} />}
      {screen}
    </div>
  );
}

// A tiny router for the dashboard's pages under /host (History API, no library).
import { useSyncExternalStore } from "react";

const subscribe = (callback) => {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
};
const current = () => window.location.pathname.replace(/\/+$/, "") || "/";

export function usePath() {
  return useSyncExternalStore(subscribe, current);
}

export function navigate(to) {
  if (to === current()) return;
  window.history.pushState(null, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo?.(0, 0);
}

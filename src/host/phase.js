// Labels and the main action for each phase, shared by the dashboard pages,
// Present mode and the stage window.

export function isLive(view) {
  return Boolean(view) && view.phase !== "lobby" && view.phase !== "podium";
}

export function phaseLabel(view) {
  switch (view.phase) {
    case "lobby":
      return "Lobby";
    case "get_ready":
      return "Starting";
    case "question":
      return `Question ${view.q} of ${view.total}`;
    case "reveal":
      return `Answer to question ${view.q}`;
    case "top3":
      return `Top 3 after question ${view.q}`;
    case "podium":
      return "Final results";
    default:
      return view.phase;
  }
}

// The main button for each phase: also right arrow or space.
export function primaryAction(view) {
  switch (view?.phase) {
    case "lobby":
      return { label: "Start the quiz", action: "start", disabled: view.players.accepted.length === 0 };
    case "question":
      return { label: "End timer", action: "next" };
    case "reveal":
      return { label: view.q >= view.total ? "Show results" : "Show top 3", action: "next" };
    case "top3":
      return { label: "Next question", action: "next" };
    default:
      return null;
  }
}

import { useEffect } from "react";
import Stage from "./stage/Stage.jsx";
import { primaryAction } from "./phase.js";
import { LIGHT, SECONDARY } from "./buttons.js";

// Present mode: the stage full screen in this tab (for a mirrored projector).
// The controls show on hover; right arrow or space moves on, P or Escape exits.
export default function PresentOverlay({ view, act, busy, onExit }) {
  useEffect(() => {
    document.documentElement.requestFullscreen?.().catch(() => {});
    return () => {
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, []);

  const primary = primaryAction(view);
  return (
    <div className="fixed inset-0 z-50 bg-night-950">
      <Stage view={view} className="h-full w-full" />
      <div className="group fixed inset-x-0 bottom-0 flex justify-end gap-2 p-3">
        <div className="flex gap-2 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100 motion-reduce:transition-none">
          {primary && (
            <button type="button" className={LIGHT} onClick={() => act(primary.action)} disabled={busy || primary.disabled}>
              {primary.label}
            </button>
          )}
          <button type="button" className={SECONDARY} onClick={onExit}>
            Exit (Esc)
          </button>
        </div>
      </div>
    </div>
  );
}

// Shared looks for the dashboard (Knowlers palette): buttons, panels, form fields.
export const BTN =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none";
export const PRIMARY = `${BTN} bg-leaf-400 text-night-950 shadow-lg shadow-leaf-400/10 hover:bg-leaf-300`;
export const LIGHT = `${BTN} bg-white text-night-950 hover:bg-leaf-200`;
export const SECONDARY = `${BTN} bg-night-800 text-white ring-1 ring-white/5 hover:bg-night-700`;
export const DANGER = `${BTN} bg-rose-500/15 text-rose-200 hover:bg-rose-500/25`;
export const LINK =
  "rounded-full px-2.5 py-1 text-xs font-semibold text-night-300 transition hover:bg-night-700 hover:text-white disabled:opacity-40 motion-reduce:transition-none";

export const PANEL = "rounded-3xl bg-night-850 ring-1 ring-white/5";
export const FIELD =
  "w-full rounded-xl bg-night-800 px-3 py-2 text-white ring-1 ring-white/10 outline-none placeholder:text-night-300/60 focus:ring-2 focus:ring-leaf-400";
export const LABEL = "text-xs font-bold text-night-300";
export const CHIP = "inline-flex items-center gap-1.5 rounded-full bg-night-800 px-3 py-1 text-xs font-semibold text-night-200 ring-1 ring-white/5";

// Place badges: green, silver, bronze.
export const MEDALS = {
  1: "bg-leaf-400 text-night-950",
  2: "bg-slate-200 text-night-950",
  3: "bg-orange-300 text-night-950",
};

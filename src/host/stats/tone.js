// The color of a fraction (0 to 1): green from 70%, amber from 40%, otherwise red.
// null is neutral. Ring strokes; TEXT_TONE maps a stroke to its text color.
export function tone(value) {
  if (value === null || value === undefined) return "stroke-night-600";
  if (value >= 0.7) return "stroke-leaf-400";
  if (value >= 0.4) return "stroke-amber-300";
  return "stroke-rose-400";
}

export const TEXT_TONE = {
  "stroke-leaf-400": "text-leaf-300",
  "stroke-amber-300": "text-amber-200",
  "stroke-rose-400": "text-rose-300",
  "stroke-night-600": "text-night-300",
};

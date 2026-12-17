export const LETTERS = ["A", "B", "C", "D"];

export function ordinal(n) {
  const v = n % 100;
  const suffix = v >= 11 && v <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th";
  return `${n}${suffix}`;
}

export function formatNumber(n) {
  return Number(n || 0).toLocaleString("en-US");
}

export function initials(name) {
  const words = name.trim().split(/[\s_.-]+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[1]].map((w) => Array.from(w)[0]) : Array.from(name.trim()).slice(0, 2);
  return letters.join("").toUpperCase();
}

export function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export function secondsLeft(deadline, now) {
  if (!deadline) return 0;
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

// 1 → "1 question"; 12 → "12 questions".
export function plural(n, word) {
  return `${formatNumber(n)} ${n === 1 ? word : `${word}s`}`;
}

// 0.55 → "55%"; null → "–".
export function percent(fraction) {
  return fraction === null || fraction === undefined ? "–" : `${Math.round(fraction * 100)}%`;
}

// 4200 → "4.2 s"; 65000 → "1:05"; null → "–".
export function duration(ms) {
  if (ms === null || ms === undefined) return "–";
  const s = ms / 1000;
  if (s < 60) return `${s < 10 ? s.toFixed(1) : Math.round(s)} s`;
  const whole = Math.round(s);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

// A timestamp as "17 Dec 2026, 10:02" in the browser's time zone.
export function dateTime(ms) {
  if (!ms) return "–";
  return new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function timeOfDay(ms) {
  if (!ms) return "–";
  return new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

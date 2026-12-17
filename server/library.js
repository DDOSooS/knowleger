// Pure helpers for the quiz library: ids, catalog entries, and the file format.
// The library holds the quizzes created, imported, or duplicated in the dashboard.

export const MAX_LIBRARY_QUIZZES = 50;

// Catalog entry: what the dashboard lists (no questions).
export function catalogEntry(id, quiz, builtIn = false) {
  return { id, title: quiz.title, count: quiz.questions.length, seconds: quiz.seconds, builtIn };
}

// Built-in quizzes first, then the library in the order it was created.
export function fullCatalog(builtIn, library) {
  return [
    ...Object.entries(builtIn).map(([id, quiz]) => catalogEntry(id, quiz, true)),
    ...library.map((entry) => ({ ...entry, builtIn: false })),
  ];
}

// A quiz id from its title: letters, digits and "_", unique among `taken`.
export function newQuizId(title, taken) {
  const base =
    title
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 30) || "quiz";
  return uniqueId(base, taken);
}

export function uniqueId(base, taken) {
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}_${n}`)) n += 1;
  return `${base}_${n}`;
}

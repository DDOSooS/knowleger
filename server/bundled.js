// Loads the built-in quizzes from questions/*.json. They are read-only: the dashboard
// can duplicate them into the library. vercel.json includes questions/** in the
// function bundle (functions.includeFiles).

import { readdirSync, readFileSync } from "node:fs";
import { validateQuestions } from "../shared/validateQuestions.js";

const DIR = new URL("../questions/", import.meta.url);

// → { <quizId>: { title, seconds, questions } }
export function loadBuiltIn() {
  const files = readdirSync(DIR).filter((f) => f.endsWith(".json")).sort();
  const quizzes = {};
  for (const file of files) {
    const result = validateQuestions(JSON.parse(readFileSync(new URL(file, DIR), "utf8")));
    if (!result.ok) throw new Error(`questions/${file} is invalid:\n${result.errors.join("\n")}`);
    for (const [id, quiz] of Object.entries(result.bank.quizzes)) {
      if (quizzes[id]) throw new Error(`Quiz id "${id}" appears in more than one file in questions/.`);
      quizzes[id] = quiz;
    }
  }
  if (Object.keys(quizzes).length === 0) throw new Error("No question files found in questions/.");
  return quizzes;
}

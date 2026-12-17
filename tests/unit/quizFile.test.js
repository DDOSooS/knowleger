import { describe, expect, it } from "vitest";
import { TEMPLATE_FILE, quizToFile } from "../../shared/quizFile.js";
import { validateQuestions } from "../../shared/validateQuestions.js";
import { loadBuiltIn } from "../../server/bundled.js";
import { newQuizId, uniqueId } from "../../server/library.js";

describe("quiz files", () => {
  it("the template is a valid question file", () => {
    expect(validateQuestions(TEMPLATE_FILE).ok).toBe(true);
  });

  it("an exported quiz imports back unchanged", () => {
    for (const [id, quiz] of Object.entries(loadBuiltIn())) {
      const result = validateQuestions(JSON.parse(JSON.stringify(quizToFile(id, quiz))));
      expect(result.ok).toBe(true);
      expect(result.bank.quizzes[id]).toEqual(quiz);
    }
  });
});

describe("quiz ids", () => {
  it("come from the title and are unique", () => {
    expect(newQuizId("Week 3: Loops!", new Set())).toBe("week_3_loops");
    expect(newQuizId("Week 3: Loops!", new Set(["week_3_loops"]))).toBe("week_3_loops_2");
    expect(newQuizId("Été", new Set())).toBe("ete");
    expect(newQuizId("???", new Set())).toBe("quiz");
    expect(newQuizId("x".repeat(80), new Set())).toHaveLength(30);
    expect(uniqueId("a", new Set(["a", "a_2"]))).toBe("a_3");
  });
});

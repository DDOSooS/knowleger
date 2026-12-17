import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validateQuestions } from "../../shared/validateQuestions.js";

const dir = new URL("../../questions/", import.meta.url);

const question = (over = {}) => ({
  id: "q1",
  section: "Data types",
  question: "What does this code print?",
  code: 'print("5" + "5")',
  options: ["10", "55", "5 + 5", "An error"],
  answer: 1,
  ...over,
});
const file = (questions = [question()], over = {}) => ({
  seconds_per_question: 40,
  quizzes: { quiz1: { title: "Quiz 1", questions } },
  ...over,
});
const errorsOf = (json) => {
  const result = validateQuestions(json);
  expect(result.ok).toBe(false);
  return result.errors;
};
const P = 'Quiz "quiz1", question 1';

describe("validateQuestions", () => {
  it("accepts the three bundled files", () => {
    const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
    expect(files).toEqual(["quiz1.json", "quiz2_no_imports.json", "quiz2_with_imports.json"]);
    const counts = files.map((f) => {
      const result = validateQuestions(JSON.parse(readFileSync(new URL(f, dir), "utf8")));
      expect(result.errors).toBeUndefined();
      return Object.values(result.bank.quizzes)[0].questions.length;
    });
    expect(counts).toEqual([10, 15, 15]);
  });

  it("returns a normalized bank", () => {
    const result = validateQuestions(
      file([question({ id: undefined, section: "  Loops ", question: "  Why? ", code: "\n\n  x = 1\n  print(x)  \n", options: [" a ", "b", "c", "d"] })]),
    );
    expect(result.ok).toBe(true);
    expect(result.bank.quizzes.quiz1).toEqual({
      title: "Quiz 1",
      seconds: 40,
      questions: [{ id: "quiz1_1", section: "Loops", question: "Why?", code: "  x = 1\n  print(x)", options: ["a", "b", "c", "d"], answer: 1 }],
    });
  });

  it("defaults to 40 seconds and treats null optional fields as missing", () => {
    const result = validateQuestions({ quizzes: { quiz1: { title: "Q", questions: [question({ code: null, section: null, id: null })] } } });
    expect(result.ok).toBe(true);
    expect(result.bank.seconds_per_question).toBe(40);
    expect(result.bank.quizzes.quiz1.questions[0]).toMatchObject({ code: null, section: null, id: "quiz1_1" });
  });

  it("generates ids that don't collide with given ones", () => {
    const result = validateQuestions(file([question({ id: "quiz1_1" }), question({ id: undefined })]));
    expect(result.bank.quizzes.quiz1.questions.map((q) => q.id)).toEqual(["quiz1_1", "quiz1_2"]);
  });

  const cases = [
    ["a non-object file", [], 'The file must be a JSON object with a "quizzes" field.'],
    ["seconds below 10", file(undefined, { seconds_per_question: 5 }), '"seconds_per_question" must be a whole number from 10 to 120.'],
    ["seconds not whole", file(undefined, { seconds_per_question: 30.5 }), '"seconds_per_question" must be a whole number from 10 to 120.'],
    ["missing quizzes", { seconds_per_question: 40 }, '"quizzes" is required and must be an object of quizzes.'],
    ["no quizzes", { quizzes: {} }, '"quizzes" must have 1 to 10 quizzes.'],
    [
      "11 quizzes",
      { quizzes: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`q${i}`, { title: "T", questions: [question()] }])) },
      '"quizzes" must have 1 to 10 quizzes.',
    ],
    ["a bad quiz id", { quizzes: { "quiz 1": { title: "T", questions: [question()] } } }, 'Quiz "quiz 1": the quiz id can only use letters, digits, "_" and "-".'],
    ["a quiz that isn't an object", { quizzes: { quiz1: [] } }, 'Quiz "quiz1" must be an object with "title" and "questions".'],
    ["a missing title", { quizzes: { quiz1: { questions: [question()] } } }, 'Quiz "quiz1": "title" must be 1 to 100 characters.'],
    ["a long title", { quizzes: { quiz1: { title: "x".repeat(101), questions: [question()] } } }, 'Quiz "quiz1": "title" must be 1 to 100 characters.'],
    ["no questions", file([]), 'Quiz "quiz1": "questions" must be a list of 1 to 50 questions.'],
    ["51 questions", file(Array.from({ length: 51 }, (_, i) => question({ id: `q${i}` }))), 'Quiz "quiz1": "questions" must be a list of 1 to 50 questions.'],
    ["a question that isn't an object", file(["What?"]), `${P} must be an object.`],
    ["a duplicate id", file([question(), question()]), 'Quiz "quiz1", question 2: "id" "q1" is already used in this quiz.'],
    ["a bad id", file([question({ id: { x: 1 } })]), `${P}: "id" must be text.`],
    ["a long section", file([question({ section: "x".repeat(41) })]), `${P}: "section" must be text of up to 40 characters.`],
    ["a missing question", file([question({ question: "  " })]), `${P}: "question" must be 1 to 300 characters.`],
    ["a long question", file([question({ question: "x".repeat(301) })]), `${P}: "question" must be 1 to 300 characters.`],
    ["long code", file([question({ code: "x".repeat(801) })]), `${P}: "code" must be text of up to 800 characters.`],
    ["code that isn't text", file([question({ code: ["print(1)"] })]), `${P}: "code" must be text of up to 800 characters.`],
    ["3 options", file([question({ options: ["a", "b", "c"] })]), `${P}: "options" must be a list of exactly 4 answers.`],
    ["an empty option", file([question({ options: ["a", " ", "c", "d"] })]), `${P}: option B must be text of 1 to 80 characters.`],
    ["a long option", file([question({ options: ["a", "b", "c", "x".repeat(81)] })]), `${P}: option D must be text of 1 to 80 characters.`],
    ["an option that isn't text", file([question({ options: [10, "b", "c", "d"] })]), `${P}: option A must be text of 1 to 80 characters.`],
    ["a missing answer", file([question({ answer: undefined })]), `${P}: "answer" must be 0, 1, 2, or 3.`],
    ["answer 4", file([question({ answer: 4 })]), `${P}: "answer" must be 0, 1, 2, or 3.`],
    ['answer "B"', file([question({ answer: "B" })]), `${P}: "answer" must be 0, 1, 2, or 3.`],
  ];

  it.each(cases)("rejects %s", (_label, json, message) => {
    expect(errorsOf(json)).toContain(message);
  });

  it("returns every error, not just the first", () => {
    const errors = errorsOf({
      seconds_per_question: 500,
      quizzes: {
        quiz1: {
          title: "",
          questions: [question({ answer: 7 }), question({ id: "q2", options: ["a"], question: "" })],
        },
      },
    });
    expect(errors).toEqual([
      '"seconds_per_question" must be a whole number from 10 to 120.',
      'Quiz "quiz1": "title" must be 1 to 100 characters.',
      'Quiz "quiz1", question 1: "answer" must be 0, 1, 2, or 3.',
      'Quiz "quiz1", question 2: "question" must be 1 to 300 characters.',
      'Quiz "quiz1", question 2: "options" must be a list of exactly 4 answers.',
    ]);
  });
});

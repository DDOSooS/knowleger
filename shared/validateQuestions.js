// Validates a question file (see QUESTIONS.md). Used by the server on upload and by
// the dashboard to preview a file before sending it. Pure: no I/O, no DOM.
//
// validateQuestions(json) → { ok: true, bank } | { ok: false, errors: string[] }
//
// The returned bank is normalized: strings are trimmed, missing ids are filled in,
// missing optional fields are null, and every quiz carries its `seconds`.

export const LIMITS = {
  minSeconds: 10,
  maxSeconds: 120,
  defaultSeconds: 40,
  maxQuizzes: 10,
  maxTitle: 100,
  maxQuestions: 50,
  maxSection: 40,
  maxQuestion: 300,
  maxCode: 800,
  maxOption: 80,
};

const LETTERS = ["A", "B", "C", "D"];
const QUIZ_ID = /^[A-Za-z0-9_-]+$/;

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isMissing = (v) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

// Code keeps its indentation: drop leading blank lines and trailing whitespace only.
const trimCode = (s) => s.replace(/^(?:[ \t]*\r?\n)+/, "").trimEnd();

export function validateQuestions(json) {
  const errors = [];

  if (!isObject(json)) {
    return { ok: false, errors: ['The file must be a JSON object with a "quizzes" field.'] };
  }

  let seconds = LIMITS.defaultSeconds;
  if (json.seconds_per_question !== undefined && json.seconds_per_question !== null) {
    const s = json.seconds_per_question;
    if (!Number.isInteger(s) || s < LIMITS.minSeconds || s > LIMITS.maxSeconds) {
      errors.push(`"seconds_per_question" must be a whole number from ${LIMITS.minSeconds} to ${LIMITS.maxSeconds}.`);
    } else {
      seconds = s;
    }
  }

  if (!isObject(json.quizzes)) {
    errors.push('"quizzes" is required and must be an object of quizzes.');
    return { ok: false, errors };
  }

  const entries = Object.entries(json.quizzes);
  if (entries.length < 1 || entries.length > LIMITS.maxQuizzes) {
    errors.push(`"quizzes" must have 1 to ${LIMITS.maxQuizzes} quizzes.`);
  }

  const quizzes = {};
  for (const [quizId, quiz] of entries.slice(0, LIMITS.maxQuizzes)) {
    const where = `Quiz "${quizId}"`;
    if (!QUIZ_ID.test(quizId)) {
      errors.push(`${where}: the quiz id can only use letters, digits, "_" and "-".`);
    }
    if (!isObject(quiz)) {
      errors.push(`${where} must be an object with "title" and "questions".`);
      continue;
    }

    const title = typeof quiz.title === "string" ? quiz.title.trim() : "";
    if (title.length < 1 || title.length > LIMITS.maxTitle) {
      errors.push(`${where}: "title" must be 1 to ${LIMITS.maxTitle} characters.`);
    }

    if (!Array.isArray(quiz.questions) || quiz.questions.length < 1 || quiz.questions.length > LIMITS.maxQuestions) {
      errors.push(`${where}: "questions" must be a list of 1 to ${LIMITS.maxQuestions} questions.`);
      continue;
    }

    const usedIds = new Set();
    const questions = quiz.questions.map((q, i) => validateQuestion(q, `${where}, question ${i + 1}`, errors, usedIds));

    // Fill in missing ids once every given id is known, so generated ids never collide.
    let n = 0;
    for (const q of questions) {
      if (q && !q.id) {
        do n += 1;
        while (usedIds.has(`${quizId}_${n}`));
        q.id = `${quizId}_${n}`;
        usedIds.add(q.id);
      }
    }

    quizzes[quizId] = { title, seconds, questions };
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, bank: { seconds_per_question: seconds, quizzes } };
}

/**
 * Validates one quiz from the dashboard editor: { title, seconds, questions }.
 * Same rules as a file; messages name the question ("Question 4: …").
 * → { ok: true, quiz: { title, seconds, questions } } | { ok: false, errors }
 */
export function validateQuiz(draft) {
  const result = validateQuestions({
    seconds_per_question: draft?.seconds,
    quizzes: { draft: { title: draft?.title, questions: draft?.questions } },
  });
  if (result.ok) return { ok: true, quiz: result.bank.quizzes.draft };
  const errors = result.errors.map((e) => {
    const text = e
      .replace(/^Quiz "draft"(?::|,) /, "")
      .replace('"seconds_per_question"', "Seconds per question")
      .replace('"title" must', "The title must")
      .replace('"questions" must be a list of', "A quiz needs")
      .replace('"answer" must be 0, 1, 2, or 3.', "mark the correct answer.")
      .replace(/"(question|code|section)" must/, "the $1 must");
    return text.charAt(0).toUpperCase() + text.slice(1);
  });
  return { ok: false, errors };
}

function validateQuestion(q, where, errors, usedIds) {
  if (!isObject(q)) {
    errors.push(`${where} must be an object.`);
    return null;
  }

  let id = null;
  if (!isMissing(q.id)) {
    if (typeof q.id !== "string" && typeof q.id !== "number") {
      errors.push(`${where}: "id" must be text.`);
    } else {
      id = String(q.id).trim();
      if (usedIds.has(id)) errors.push(`${where}: "id" "${id}" is already used in this quiz.`);
      usedIds.add(id);
    }
  }

  let section = null;
  if (!isMissing(q.section)) {
    if (typeof q.section !== "string" || q.section.trim().length > LIMITS.maxSection) {
      errors.push(`${where}: "section" must be text of up to ${LIMITS.maxSection} characters.`);
    } else {
      section = q.section.trim();
    }
  }

  const text = typeof q.question === "string" ? q.question.trim() : "";
  if (text.length < 1 || text.length > LIMITS.maxQuestion) {
    errors.push(`${where}: "question" must be 1 to ${LIMITS.maxQuestion} characters.`);
  }

  let code = null;
  if (!isMissing(q.code)) {
    if (typeof q.code !== "string" || trimCode(q.code).length > LIMITS.maxCode) {
      errors.push(`${where}: "code" must be text of up to ${LIMITS.maxCode} characters.`);
    } else {
      code = trimCode(q.code);
    }
  }

  let options = [];
  if (!Array.isArray(q.options) || q.options.length !== 4) {
    errors.push(`${where}: "options" must be a list of exactly 4 answers.`);
  } else {
    options = q.options.map((opt, j) => {
      const value = typeof opt === "string" ? opt.trim() : "";
      if (typeof opt !== "string" || value.length < 1 || value.length > LIMITS.maxOption) {
        errors.push(`${where}: option ${LETTERS[j]} must be text of 1 to ${LIMITS.maxOption} characters.`);
      }
      return value;
    });
  }

  if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) {
    errors.push(`${where}: "answer" must be 0, 1, 2, or 3.`);
  }

  return { id, section, question: text, code, options, answer: q.answer };
}

# Question files

Quizzes come from two places:

- **Built-in quizzes:** the `.json` files in `questions/`, bundled with the app. They are read-only in the dashboard (duplicate one to change it). To add a built-in quiz, add a file here and deploy.
- **The library:** quizzes created in the dashboard's quiz editor (Quizzes page), duplicated from another quiz, or imported from a `.json` file (Dev tools page). They are stored in Redis and kept until deleted.

Both use the format below; **Export** in Dev tools downloads any quiz in this format, and **Download a template** gives a small example file.

## Format

One file holds one or more quizzes.

```json
{
  "seconds_per_question": 40,
  "quizzes": {
    "quiz1": {
      "title": "Quiz 1: Data types, variables, and conditionals",
      "questions": [
        {
          "id": "q1_02",
          "section": "Data types",
          "question": "What does this code print?",
          "code": "print(\"5\" + \"5\")",
          "options": ["10", "55", "5 + 5", "An error"],
          "answer": 1
        },
        {
          "id": "q1_03",
          "section": "Data types",
          "question": "Which collection removes duplicate values automatically?",
          "options": ["list", "tuple", "set", "dict"],
          "answer": 2
        }
      ]
    }
  }
}
```

| Field | Required | Rule |
|---|---|---|
| `seconds_per_question` | no | Whole number from 10 to 120; default 40 |
| `quizzes` | yes | Object with 1 to 10 quizzes; each key is the quiz id (letters, digits, `_`, `-`) |
| `title` | yes | 1 to 100 characters |
| `questions` | yes | 1 to 50 questions |
| `id` | no | Unique inside the quiz; generated if missing |
| `section` | no | Short label shown above the question, up to 40 characters |
| `question` | yes | 1 to 300 characters |
| `code` | no | Up to 800 characters; shown in a monospace block; use `\n` for new lines |
| `options` | yes | Exactly 4 non-empty strings, up to 80 characters each |
| `answer` | yes | Index of the correct option: 0 = A, 1 = B, 2 = C, 3 = D |

## Validation

`shared/validateQuestions.js` is used by the server and by the dashboard (to preview a file before importing it, and to check the quiz editor as you type):

```js
validateQuestions(json) → { ok: true, bank } | { ok: false, errors: string[] }   // a whole file
validateQuiz({ title, seconds, questions }) → { ok: true, quiz } | { ok: false, errors: string[] }   // one quiz, from the editor
```

- It checks every rule in the table and collects **all** errors, not just the first.
- Error messages name the place, for example: `Quiz "quiz1", question 4: "answer" must be 0, 1, 2, or 3.` The editor's messages are shorter: `Question 4: mark the correct answer.`
- It trims strings and fills in missing `id` values.
- Text is always rendered as text in React (never as HTML), so a question can't inject markup.

## Built-in quizzes

| File | Quiz | Questions |
|---|---|---|
| `questions/quiz1.json` | Quiz 1: Data types, variables, and conditionals | 10 |
| `questions/quiz2_no_imports.json` | Quiz 2: Python fundamentals (without imports) | 15 |
| `questions/quiz2_with_imports.json` | Quiz 2: Python fundamentals (with imports) | 15 |

The questions already exist in `quiz_questions.json` (all three quizzes in one file, same format). Split it into the three files above, or bundle it as is.

## Writing good questions

- Keep the text short: students have 40 seconds and a small screen.
- For "What does this code print?" questions, run the code first and paste the exact output as the correct option.
- Make the wrong options common mistakes, not jokes.
- Vary the position of the correct answer across A, B, C, and D.

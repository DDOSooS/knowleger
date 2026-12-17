// A quiz in the question file format (QUESTIONS.md), for export from the dashboard.
// The file can be imported again, or added to questions/ to make it built in.
export function quizToFile(id, quiz) {
  const questions = quiz.questions.map((q) => {
    const out = { id: q.id };
    if (q.section) out.section = q.section;
    out.question = q.question;
    if (q.code) out.code = q.code;
    out.options = q.options;
    out.answer = q.answer;
    return out;
  });
  return { seconds_per_question: quiz.seconds, quizzes: { [id]: { title: quiz.title, questions } } };
}

// The file "Download a template" gives (Dev tab).
export const TEMPLATE_FILE = quizToFile("my_quiz", {
  title: "My quiz",
  seconds: 40,
  questions: [
    {
      id: "my_quiz_1",
      section: "Strings",
      question: "What does this code print?",
      code: 'print("5" + "5")',
      options: ["10", "55", "Error", "5 5"],
      answer: 1,
    },
    { id: "my_quiz_2", question: "Which type is immutable?", options: ["list", "dict", "tuple", "set"], answer: 2 },
  ],
});

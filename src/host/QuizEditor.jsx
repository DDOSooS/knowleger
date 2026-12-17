import { useEffect, useMemo, useState } from "react";
import { request } from "../lib/api.js";
import { LIMITS, validateQuiz } from "../../shared/validateQuestions.js";
import QuestionCard from "./QuestionCard.jsx";
import { FIELD, PANEL, PRIMARY, SECONDARY } from "./buttons.js";
const TITLES = { new: "New quiz", edit: "Edit quiz", copy: "Duplicate quiz" };

let keys = 0;
const newKey = () => `k${++keys}`;
const blankQuestion = () => ({ key: newKey(), id: null, section: "", question: "", code: "", options: ["", "", "", ""], answer: null });
const fromServer = (q) => ({ key: newKey(), id: q.id, section: q.section ?? "", question: q.question, code: q.code ?? "", options: [...q.options], answer: q.answer });

function toPayload(draft) {
  return {
    ...(draft.id ? { id: draft.id } : {}),
    title: draft.title,
    seconds: Number(draft.seconds),
    questions: draft.questions.map((q) => ({
      ...(q.id ? { id: q.id } : {}),
      section: q.section,
      question: q.question,
      code: q.code,
      options: q.options,
      answer: q.answer,
    })),
  };
}

/**
 * Full-screen editor for a library quiz. `target`: { mode: "new" },
 * { mode: "edit", id } (a library quiz) or { mode: "copy", id } (any quiz).
 * The correct answers are visible here, so it warns not to project it.
 */
export default function QuizEditor({ target, token, onClose, onSaved }) {
  const [draft, setDraft] = useState(() =>
    target.mode === "new" ? { id: null, title: "", seconds: 40, questions: [blankQuestion()] } : null,
  );
  const [loadError, setLoadError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (target.mode === "new") return undefined;
    let cancelled = false;
    request(`host/quiz?id=${encodeURIComponent(target.id)}`, { token })
      .then(({ quiz }) => {
        if (cancelled) return;
        setDraft({
          id: target.mode === "edit" ? quiz.id : null,
          title: target.mode === "copy" ? `${quiz.title} (copy)`.slice(0, LIMITS.maxTitle) : quiz.title,
          seconds: quiz.seconds,
          questions: quiz.questions.map(fromServer),
        });
      })
      .catch((err) => !cancelled && setLoadError(err.message));
    return () => {
      cancelled = true;
    };
  }, [target, token]);

  const payload = useMemo(() => (draft ? toPayload(draft) : null), [draft]);
  const check = useMemo(() => (payload ? validateQuiz(payload) : null), [payload]);

  function update(change) {
    setDraft((d) => ({ ...d, ...change(d) }));
    setDirty(true);
    setServerErrors([]);
  }
  const setQuestion = (i, q) => update((d) => ({ questions: d.questions.map((old, j) => (j === i ? q : old)) }));
  const moveQuestion = (i, step) =>
    update((d) => {
      const questions = [...d.questions];
      [questions[i], questions[i + step]] = [questions[i + step], questions[i]];
      return { questions };
    });
  const removeQuestion = (i) => {
    const q = draft.questions[i];
    if ((q.question || q.options.some(Boolean)) && !window.confirm(`Delete question ${i + 1}?`)) return;
    update((d) => ({ questions: d.questions.filter((_, j) => j !== i) }));
  };
  const addQuestion = () => update((d) => ({ questions: [...d.questions, blankQuestion()] }));

  function close() {
    if (dirty && !window.confirm("Close without saving? Your changes will be lost.")) return;
    onClose();
  }

  async function save() {
    setShowErrors(true);
    if (!check.ok) return;
    setSaving(true);
    try {
      const result = await request("host/quiz", { method: "PUT", token, body: payload });
      onSaved(result);
    } catch (err) {
      setServerErrors(err.data?.errors ?? [err.message]);
      setSaving(false);
    }
  }

  // Escape closes (asking first if there are changes).
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const errors = serverErrors.length > 0 ? serverErrors : showErrors && check && !check.ok ? check.errors : [];

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="editor-title" className="fixed inset-0 z-40 overflow-y-auto bg-night-950 text-white">
      <header className="sticky top-0 z-10 border-b border-white/5 bg-night-900/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 px-6 py-3">
          <h1 id="editor-title" className="text-xl font-black">
            {TITLES[target.mode]}
          </h1>
          <p className="text-xs font-semibold text-amber-300">The correct answers are visible here. Don't show this screen to students.</p>
          <div className="ml-auto flex gap-2">
            <button type="button" className={SECONDARY} onClick={close}>
              Cancel
            </button>
            <button type="button" className={PRIMARY} onClick={save} disabled={!draft || saving}>
              {saving ? "Saving…" : "Save quiz"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-4 px-6 py-6">
        {loadError && (
          <p role="alert" className="rounded-2xl bg-rose-500/10 p-4 font-semibold text-rose-200 ring-1 ring-rose-400/30">
            {loadError}
          </p>
        )}
        {!draft && !loadError && <p className="text-night-300">Loading…</p>}

        {errors.length > 0 && (
          <div role="alert" className="rounded-2xl bg-rose-500/10 p-4 text-sm ring-1 ring-rose-400/30">
            <p className="font-bold text-rose-200">Fix these before saving:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-rose-100/90">
              {errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </div>
        )}

        {draft && (
          <>
            <section className={`${PANEL} grid gap-3 p-5 md:grid-cols-[12rem_1fr]`}>
              <label htmlFor="quiz-title" className="pt-2 text-sm font-semibold text-night-300">
                Title
              </label>
              <input
                id="quiz-title"
                value={draft.title}
                onChange={(e) => update(() => ({ title: e.target.value }))}
                maxLength={LIMITS.maxTitle}
                placeholder="Quiz 3: Loops and functions"
                autoFocus={target.mode === "new"}
                className={`${FIELD} text-lg font-bold`}
              />
              <label htmlFor="quiz-seconds" className="pt-2 text-sm font-semibold text-night-300">
                Seconds per question
              </label>
              <input
                id="quiz-seconds"
                type="number"
                min={LIMITS.minSeconds}
                max={LIMITS.maxSeconds}
                step={5}
                value={draft.seconds}
                onChange={(e) => update(() => ({ seconds: e.target.value }))}
                className={`${FIELD} w-32 tabular-nums`}
              />
            </section>

            {draft.questions.map((q, i) => (
              <QuestionCard
                key={q.key}
                index={i}
                count={draft.questions.length}
                question={q}
                onChange={(next) => setQuestion(i, next)}
                onMove={(step) => moveQuestion(i, step)}
                onRemove={() => removeQuestion(i)}
              />
            ))}

            <div className="flex items-center gap-3 pb-10">
              <button type="button" className={SECONDARY} onClick={addQuestion} disabled={draft.questions.length >= LIMITS.maxQuestions}>
                Add question
              </button>
              <span className="text-sm text-night-300">
                {draft.questions.length} of {LIMITS.maxQuestions} questions
              </span>
              <button type="button" className={`${PRIMARY} ml-auto`} onClick={save} disabled={saving}>
                {saving ? "Saving…" : "Save quiz"}
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

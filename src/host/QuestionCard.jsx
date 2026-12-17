import { LETTERS } from "../lib/format.js";
import { OPTION_STYLES } from "../components/optionStyles.js";
import { LIMITS } from "../../shared/validateQuestions.js";
import { FIELD, LINK as SMALL, PANEL } from "./buttons.js";

// One question in the quiz editor.
export default function QuestionCard({ index, count, question, onChange, onMove, onRemove }) {
  const n = index + 1;
  const set = (field) => (event) => onChange({ ...question, [field]: event.target.value });
  const setOption = (i) => (event) => {
    const options = [...question.options];
    options[i] = event.target.value;
    onChange({ ...question, options });
  };
  const id = (field) => `q-${question.key}-${field}`;

  return (
    <section className={`${PANEL} p-5`} aria-label={`Question ${n}`}>
      <div className="flex items-center gap-2">
        <h2 className="text-base font-extrabold">Question {n}</h2>
        <div className="ml-auto flex gap-1">
          <button type="button" className={SMALL} onClick={() => onMove(-1)} disabled={index === 0}>
            Move up
          </button>
          <button type="button" className={SMALL} onClick={() => onMove(1)} disabled={index === count - 1}>
            Move down
          </button>
          <button type="button" className={`${SMALL} hover:text-rose-200`} onClick={onRemove} disabled={count === 1}>
            Delete
          </button>
        </div>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-[12rem_1fr]">
        <label htmlFor={id("section")} className="pt-2 text-sm font-semibold text-night-300">
          Section <span className="font-normal text-night-300/70">(optional)</span>
        </label>
        <input id={id("section")} value={question.section} onChange={set("section")} maxLength={LIMITS.maxSection} placeholder="Loops" className={FIELD} />

        <label htmlFor={id("question")} className="pt-2 text-sm font-semibold text-night-300">
          Question
        </label>
        <textarea
          id={id("question")}
          value={question.question}
          onChange={set("question")}
          maxLength={LIMITS.maxQuestion}
          rows={2}
          placeholder="What does this code print?"
          className={`${FIELD} resize-y`}
        />

        <label htmlFor={id("code")} className="pt-2 text-sm font-semibold text-night-300">
          Code <span className="font-normal text-night-300/70">(optional)</span>
        </label>
        <textarea
          id={id("code")}
          value={question.code}
          onChange={set("code")}
          maxLength={LIMITS.maxCode}
          rows={question.code ? Math.min(12, question.code.split("\n").length + 1) : 2}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          placeholder={'print("5" + "5")'}
          className={`${FIELD} resize-y bg-night-950! font-mono text-sm`}
        />
      </div>

      <fieldset className="mt-4">
        <legend className="text-sm font-semibold text-night-300">Answers: select the correct one</legend>
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          {question.options.map((option, i) => {
            const correct = question.answer === i;
            return (
              <div key={i} className={`flex items-center gap-2 rounded-2xl p-1.5 ring-1 ${correct ? "bg-leaf-400/15 ring-leaf-400" : "bg-night-900 ring-white/5"}`}>
                <label className="flex cursor-pointer items-center gap-2 pl-1" title="Correct answer">
                  <input
                    type="radio"
                    name={`answer-${question.key}`}
                    checked={correct}
                    onChange={() => onChange({ ...question, answer: i })}
                    className="size-4 accent-leaf-400"
                    aria-label={`${LETTERS[i]} is the correct answer`}
                  />
                  <span className={`grid size-8 place-items-center rounded-lg text-sm font-black ${OPTION_STYLES[i]}`}>{LETTERS[i]}</span>
                </label>
                <input
                  value={option}
                  onChange={setOption(i)}
                  maxLength={LIMITS.maxOption}
                  aria-label={`Answer ${LETTERS[i]}`}
                  className={`${FIELD} ${question.code ? "font-mono text-sm" : ""}`}
                />
              </div>
            );
          })}
        </div>
      </fieldset>
    </section>
  );
}

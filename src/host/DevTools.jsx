import { useState } from "react";
import { request } from "../lib/api.js";
import { formatNumber } from "../lib/format.js";
import { validateQuestions } from "../../shared/validateQuestions.js";
import { TEMPLATE_FILE, quizToFile } from "../../shared/quizFile.js";
import { FIELD, LABEL, PANEL, PRIMARY, SECONDARY } from "./buttons.js";

const SHOW_ERRORS = 12;
const MAX_FILE = 500 * 1024;

function download(filename, data) {
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Dev tab: import question files (QUESTIONS.md format) into the library, export a
// quiz as a file (to back it up, or to add it to questions/ as a built-in quiz),
// and download a template.
export default function DevTools({ view, token, onChanged }) {
  const [preview, setPreview] = useState(null); // { name, json, quizzes } or { name, errors }
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [exportId, setExportId] = useState(view.quizId);

  async function pickFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setStatus("");
    if (!file) return;
    if (file.size > MAX_FILE) {
      setPreview({ name: file.name, errors: ["The file is larger than 500 KB."] });
      return;
    }
    let json;
    try {
      json = JSON.parse(await file.text());
    } catch (err) {
      setPreview({ name: file.name, errors: [`This is not valid JSON: ${err.message}`] });
      return;
    }
    const result = validateQuestions(json);
    if (!result.ok) {
      setPreview({ name: file.name, errors: result.errors });
      return;
    }
    const known = new Map(view.quizzes.map((q) => [q.id, q]));
    const quizzes = Object.entries(result.bank.quizzes).map(([id, quiz]) => ({
      id,
      title: quiz.title,
      count: quiz.questions.length,
      note: known.get(id)?.builtIn ? `saved as ${id}_copy` : known.has(id) ? "replaces your quiz with this id" : "",
    }));
    setPreview({ name: file.name, json, quizzes });
  }

  async function importFile() {
    setBusy(true);
    try {
      const result = await request("host/questions", { method: "POST", token, body: preview.json });
      setPreview(null);
      setStatus(`Imported ${result.imported.length === 1 ? "1 quiz" : `${result.imported.length} quizzes`} from ${preview.name}.`);
      onChanged();
    } catch (err) {
      if (err.data?.errors) setPreview({ name: preview.name, errors: err.data.errors });
      else setStatus(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function exportQuiz() {
    const id = view.quizzes.some((q) => q.id === exportId) ? exportId : view.quizId;
    setBusy(true);
    setStatus("");
    try {
      const { quiz } = await request(`host/quiz?id=${encodeURIComponent(id)}`, { token });
      download(`${id}.json`, quizToFile(id, quiz));
      setStatus(`Downloaded ${id}.json.`);
    } catch (err) {
      setStatus(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className={`${PANEL} p-4`} aria-labelledby="import-title">
        <h2 id="import-title" className="font-extrabold">
          Import questions
        </h2>
        <p className="mt-1 text-xs text-night-300">
          Add the quizzes of a .json file in the question format (QUESTIONS.md) to the library. A quiz with the id of one of your quizzes replaces it.
        </p>
        <label className={`${SECONDARY} mt-3 w-full cursor-pointer focus-within:ring-2 focus-within:ring-leaf-400`}>
          Choose a .json file
          <input type="file" accept=".json,application/json" className="sr-only" onChange={pickFile} />
        </label>

        {preview?.errors && (
          <div role="alert" className="mt-3 rounded-xl bg-rose-500/10 p-3 text-sm ring-1 ring-rose-400/30">
            <p className="font-bold text-rose-200">
              {preview.name}: {preview.errors.length === 1 ? "1 problem" : `${preview.errors.length} problems`}
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-rose-100/90">
              {preview.errors.slice(0, SHOW_ERRORS).map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
            {preview.errors.length > SHOW_ERRORS && <p className="mt-1 text-rose-200/70">…and {preview.errors.length - SHOW_ERRORS} more.</p>}
            <button type="button" className="mt-2 text-xs font-semibold text-rose-200 underline" onClick={() => setPreview(null)}>
              Close
            </button>
          </div>
        )}

        {preview?.quizzes && (
          <div className="mt-3 rounded-xl bg-emerald-500/10 p-3 text-sm ring-1 ring-emerald-400/30">
            <p className="font-bold text-emerald-200">{preview.name} looks good:</p>
            <ul className="mt-1 space-y-0.5">
              {preview.quizzes.map((q) => (
                <li key={q.id}>
                  {q.title} · {formatNumber(q.count)} questions
                  {q.note && <span className="text-amber-200"> ({q.note})</span>}
                </li>
              ))}
            </ul>
            <div className="mt-2 flex gap-2">
              <button type="button" className={PRIMARY} onClick={importFile} disabled={busy}>
                {busy ? "Importing…" : "Import"}
              </button>
              <button type="button" className={SECONDARY} onClick={() => setPreview(null)} disabled={busy}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      <section className={`${PANEL} p-4`} aria-labelledby="export-title">
        <h2 id="export-title" className="font-extrabold">
          Export a quiz
        </h2>
        <p className="mt-1 text-xs text-night-300">
          Download a quiz as a .json file, with answers. Add it to questions/ in the repository to make it built-in.
        </p>
        <label htmlFor="export-quiz" className={`${LABEL} mt-3 block`}>
          Quiz
        </label>
        <select
          id="export-quiz"
          value={view.quizzes.some((q) => q.id === exportId) ? exportId : view.quizId}
          onChange={(e) => setExportId(e.target.value)}
          className={`${FIELD} mt-1 [&>option]:bg-night-900`}
        >
          {view.quizzes.map((q) => (
            <option key={q.id} value={q.id}>
              {q.title} ({q.id})
            </option>
          ))}
        </select>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={SECONDARY} onClick={exportQuiz} disabled={busy}>
            Download .json
          </button>
          <button type="button" className={SECONDARY} onClick={() => download("template.json", TEMPLATE_FILE)}>
            Download a template
          </button>
        </div>
      </section>

      {status && (
        <p role="status" className="px-1 text-sm text-night-300">
          {status}
        </p>
      )}
    </>
  );
}

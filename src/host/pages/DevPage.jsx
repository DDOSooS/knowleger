import DevTools from "../DevTools.jsx";

// Developer tools: question files in and out (QUESTIONS.md format).
export default function DevPage({ view, token, onChanged }) {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-8 py-7">
      <header>
        <h1 className="text-3xl font-black">Dev tools</h1>
        <p className="mt-1 text-night-300">Import and export quizzes as .json files in the question format (QUESTIONS.md).</p>
      </header>
      <DevTools view={view} token={token} onChanged={onChanged} />
    </div>
  );
}

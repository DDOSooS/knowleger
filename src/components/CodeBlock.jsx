export default function CodeBlock({ code, className = "" }) {
  if (!code) return null;
  return (
    <pre
      className={`overflow-x-auto rounded-2xl bg-black/40 text-left font-mono leading-relaxed whitespace-pre text-white ring-1 ring-white/10 ${className}`}
    >
      <code>{code}</code>
    </pre>
  );
}

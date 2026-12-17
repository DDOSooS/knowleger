// An on/off switch with a visible label.
export default function Switch({ label, checked, onChange, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-white/90 hover:bg-white/5 disabled:opacity-50"
    >
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition motion-reduce:transition-none ${checked ? "bg-leaf-400" : "bg-white/20"}`}>
        <span
          className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition motion-reduce:transition-none ${checked ? "translate-x-5 bg-night-950" : ""}`}
        />
      </span>
      {label}
    </button>
  );
}

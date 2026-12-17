import Ring from "./Ring.jsx";

// One band of KPIs, separated by thin lines (like a stat strip).
export default function KpiBand({ items }) {
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-3xl bg-night-850 ring-1 ring-white/5 sm:grid-cols-3 xl:grid-cols-5">
      {items.map((item) => (
        <div key={item.label} className="border-white/5 px-5 py-4 not-last:border-r max-xl:border-b">
          <dt className="text-sm font-semibold text-night-300">{item.label}</dt>
          <dd className="mt-2 flex items-center gap-3">
            {"ring" in item && <Ring value={item.ring} className="size-10" />}
            <span className="text-3xl leading-none font-black tabular-nums">{item.value}</span>
          </dd>
          {item.hint && <dd className="mt-2 text-xs font-medium text-night-300">{item.hint}</dd>}
        </div>
      ))}
    </dl>
  );
}

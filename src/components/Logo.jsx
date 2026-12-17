// The Knowlers wordmark: two linked rings and the name.
export function LogoMark({ className = "size-7" }) {
  return (
    <svg viewBox="0 0 32 20" className={className} aria-hidden="true">
      <circle cx="10" cy="10" r="7" fill="none" stroke="#52dd8c" strokeWidth="3.2" />
      <circle cx="22" cy="10" r="7" fill="none" stroke="#8ff0b6" strokeWidth="3.2" />
    </svg>
  );
}

export default function Logo({ className = "", size = "text-lg" }) {
  return (
    <span className={`inline-flex items-center gap-2 font-black tracking-tight ${size} ${className}`}>
      <LogoMark className="h-[1.1em] w-[1.75em]" />
      Knowlers
    </span>
  );
}

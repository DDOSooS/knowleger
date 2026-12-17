// Centered content area for the simple phone screens.
export default function Screen({ children, className = "" }) {
  return <div className={`flex flex-1 flex-col items-center justify-center gap-5 px-6 pb-10 text-center ${className}`}>{children}</div>;
}

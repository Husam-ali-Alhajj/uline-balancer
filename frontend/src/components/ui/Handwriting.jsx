// The red pencil: fixed words only ("Parts in", "Parts out", "cycle limit"), never text that changes.
export default function Handwriting({ children, className = "" }) {
  return <span className={`whitespace-nowrap font-hand text-[28px] font-bold leading-8 text-pencil ${className}`}>{children}</span>;
}

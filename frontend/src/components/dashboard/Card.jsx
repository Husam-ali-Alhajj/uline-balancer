// A Dashboard card (docs/design/Main.dc.html): title on the left, a note or link on the right, then the body.
export default function Card({ title, note, children, testId }) {
  return (
    <section className="min-w-0 rounded-lg border border-border bg-white" data-testid={testId}>
      <div className="flex items-baseline justify-between gap-3 px-4 pb-2 pt-3.5">
        <h2 className="text-sm font-semibold">{title}</h2>
        {note && <span className="text-[12.5px] text-text-2">{note}</span>}
      </div>
      {children}
    </section>
  );
}

// Light placeholder rows while the data loads (no spinners).
export function SkeletonRows({ rows = 4, className = "px-4 pb-4" }) {
  return (
    <div className={`flex flex-col gap-2.5 ${className}`} aria-hidden="true" data-testid="skeleton">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-4 rounded bg-surf2" style={{ width: `${92 - (i % 3) * 14}%` }} />
      ))}
    </div>
  );
}

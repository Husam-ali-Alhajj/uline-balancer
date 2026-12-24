// One operator's load: dark is work, hatched is idle. share: 0 to 1 of the cycle time. The number is written next to it.
export default function LoadBar({ share, className = "h-[19px]" }) {
  const percent = Math.min(100, Math.max(0, (share ?? 0) * 100));
  return (
    <span aria-hidden="true" className={`load-bar block border-[1.5px] border-ink ${className}`}>
      <span data-build="bar" className="block h-full origin-left bg-ink" style={{ width: `${percent}%` }} />
    </span>
  );
}

// How far a run is, from real numbers (max unknown: an empty bar).
export function ProgressBar({ value, max, label }) {
  const known = max > 0;
  return (
    <div
      className="h-6 overflow-hidden rounded-[7px] border-[1.5px] border-ink bg-card"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={known ? max : undefined}
      aria-valuenow={known ? value : undefined}
    >
      <div className="h-full bg-ink transition-[width]" style={{ width: `${known ? Math.min(100, Math.max(0, (value / max) * 100)) : 0}%` }} />
    </div>
  );
}

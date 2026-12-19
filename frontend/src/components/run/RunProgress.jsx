import { useEffect, useState } from "react";

// "Run in progress" from docs/design/design/States.dc.html, from real server values only:
// progress.generation / progress.max_generations, and the time since started_at (no elapsed time without it).
export default function RunProgress({ run }) {
  const generation = run?.progress?.generation ?? 0;
  const max = run?.progress?.max_generations;
  const startedAt = Date.parse(run?.started_at ?? "");
  const hasStart = Number.isFinite(startedAt);
  const now = useNow(hasStart);

  if (run?.status === "queued" || !(max > 0)) {
    return <p className="text-sm text-text-2">{run?.status === "queued" ? "Waiting for a free worker..." : "Starting..."}</p>;
  }

  const percent = Math.min(100, Math.max(0, (generation / max) * 100));
  const elapsed = Math.max(0, (now - startedAt) / 1000); // max(0, ...): the server clock may be a little ahead
  return (
    <div className="flex max-w-xl flex-col gap-2.5 rounded-lg border border-border bg-white px-4 py-3.5" data-testid="run-progress">
      <div className="flex justify-between text-sm">
        <span className="font-semibold">Balancing</span>
        {hasStart && <span className="num font-mono text-[13px] text-text-2">{elapsed.toFixed(1)} s elapsed</span>}
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-sm bg-[#E3E9EB]"
        role="progressbar"
        aria-label="Run progress"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={generation}
      >
        <div className="h-1.5 bg-teal transition-[width]" style={{ width: `${percent}%` }} />
      </div>
      <div className="num font-mono text-[13px] text-text-2">
        Generation {generation} of {max}
      </div>
    </div>
  );
}

// The current time, refreshed a few times a second while active.
function useNow(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now()); // at once, not only after the first tick
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

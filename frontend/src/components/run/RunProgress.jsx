import { useEffect, useState } from "react";
import { ProgressBar } from "../ui/LoadBar.jsx";
import { Receipt } from "../ui/Receipt.jsx";
import { Loading } from "../ui/States.jsx";

// A run in progress (docs/design-v2/screens/05-running), from real server values only:
// progress.generation / progress.max_generations, and the time since started_at (no elapsed time without it).
// The server first reports progress after about a second; until then a running run shows the empty bar.
export default function RunProgress({ run }) {
  const generation = run?.progress?.generation ?? 0;
  const max = run?.progress?.max_generations;
  const startedAt = Date.parse(run?.started_at ?? "");
  const hasStart = Number.isFinite(startedAt);
  const now = useNow(hasStart);

  if (run?.status === "queued") return <Loading>Waiting to start...</Loading>;

  const elapsed = Math.max(0, (now - startedAt) / 1000); // max(0, ...): the server clock may be a little ahead
  return (
    <Receipt title="Balancing" className="max-w-xl" data-testid="run-progress">
      <div className="p-[18px]">
        <ProgressBar value={generation} max={max} label="Run progress" />
        <div className="num mt-2.5 flex justify-between font-mono text-[14.5px] font-semibold">
          <span>{max > 0 ? `Generation ${generation} of ${max}` : "Starting..."}</span>
          {hasStart && <span>{elapsed.toFixed(1)} s elapsed</span>}
        </div>
      </div>
    </Receipt>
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

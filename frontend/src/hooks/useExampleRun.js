import { useState } from "react";
import { exampleInput } from "../lib/taskForm.js";
import { useCountdown } from "./useCountdown.js";
import { BUSY_PAUSE_S, useStartRun } from "./useStartRun.js";

// Runs the six-task example in one click, for the Dashboard. The page has two buttons for it, so start(source)
// remembers which one was clicked and a problem is shown next to that button.
// -> { start, source, pending, disabled, waitSeconds, error }
export function useExampleRun() {
  const [source, setSource] = useState(null);
  const [waitSeconds, startWait] = useCountdown(); // 429 rate_limited: the Retry-After seconds
  const [busySeconds, startBusy] = useCountdown(); // 429 too_many_active_runs: a short pause
  const run = useStartRun({ onRateLimited: startWait, onBusy: () => startBusy(BUSY_PAUSE_S) });

  return {
    start: (from) => {
      setSource(from);
      run.mutate(exampleInput);
    },
    source,
    pending: run.isPending,
    disabled: run.isPending || waitSeconds > 0 || busySeconds > 0,
    waitSeconds,
    error: run.isError && run.error?.code !== "rate_limited" ? run.error : null, // rate_limited has its own panel
  };
}

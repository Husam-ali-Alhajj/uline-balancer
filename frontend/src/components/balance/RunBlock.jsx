import StartProblem from "../StartProblem.jsx";
import Button from "../ui/Button.jsx";

// Why Run is disabled (or that it is ready), always shown under the button.
function reason({ validation, touched, problemCount }) {
  if (!touched) return "Fill in the form, or load the example, to run.";
  if (validation.status === "unavailable") return "Can't check the input right now. You can still run.";
  if (problemCount > 0) return problemCount === 1 ? "Fix the problem above to run." : "Fix the problems above to run.";
  if (validation.status === "waiting") return "Checking the input...";
  return "The input is valid.";
}

// The Run balancer button, with the reason under it, or above it why POST /runs refused the run.
// waitSeconds > 0: a 429 rate_limited countdown is running; the panel shows and Run stays off until it reaches 0.
// busy: a 429 too_many_active_runs a moment ago; Run is off for a few seconds and the server's message shows.
export default function RunBlock({ validation, touched, blocked, run, onRun, tasks, waitSeconds, busy, unit }) {
  const problemCount = validation.errors.length;
  const waiting = waitSeconds > 0;
  const refused = run.isError && run.error?.code !== "rate_limited";
  return (
    <div>
      {(waiting || refused) && (
        <div className="mb-3">
          <StartProblem waitSeconds={waitSeconds} error={run.error} tasks={tasks} compact />
        </div>
      )}
      <Button
        variant="primary"
        className="min-h-[54px] w-full"
        disabled={blocked || run.isPending || waiting || busy}
        onClick={onRun}
      >
        {run.isPending ? "Starting..." : waiting ? `Run again in ${waitSeconds} s` : "Run balancer"}
      </Button>
      {!waiting && !refused && (
        <p className="mt-2.5 text-center text-[16px] italic leading-[22px] text-ink-muted" data-testid="run-reason">
          {reason({ validation, touched, problemCount })}
        </p>
      )}
      {unit === "s" && (
        <p className="mt-1 text-center text-[15px] italic leading-5 text-ink-muted" data-testid="unit-note">
          Server messages show times in minutes.
        </p>
      )}
    </div>
  );
}

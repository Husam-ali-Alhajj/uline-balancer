import { describePath } from "../../lib/validationErrors.js";
import { GENERIC_ERROR } from "../../lib/messages.js";
import RateLimitPanel from "../RateLimitPanel.jsx";

// Why Run is disabled (or that it is ready), always shown under the button.
function reason({ validation, touched, problemCount }) {
  if (!touched) return "Fill in the form, or load the example, to run.";
  if (validation.status === "unavailable") return "Can't check the input right now";
  if (problemCount > 0) return problemCount === 1 ? "Fix the problem above to run." : "Fix the problems above to run.";
  if (validation.status === "waiting") return "Checking the input...";
  return "The input is valid.";
}

// The Run balancer button, and under it the reason or why POST /runs refused the run.
// waitSeconds > 0: a 429 rate_limited countdown is running; the panel shows and Run stays off until it reaches 0.
// busy: a 429 too_many_active_runs a moment ago; Run is off for a few seconds and the server's message shows.
export default function RunBlock({ validation, touched, blocked, run, onRun, tasks, waitSeconds, busy, unit }) {
  const problemCount = validation.errors.length;
  const waiting = waitSeconds > 0;
  const code = run.isError ? run.error?.code : null;
  const busyError = code === "too_many_active_runs" ? run.error : null;
  const runError = run.isError && code !== "rate_limited" && !busyError ? run.error : null;
  return (
    <div>
      {waiting && (
        <div className="mt-3.5">
          <RateLimitPanel seconds={waitSeconds} />
        </div>
      )}
      <button
        className="btn mt-3.5 h-10 w-full rounded border border-teal bg-teal text-sm font-medium text-white disabled:border-[#CBD5DA] disabled:bg-[#EDF1F2] disabled:text-[#6E7D86]"
        disabled={blocked || run.isPending || waiting || busy}
        onClick={onRun}
      >
        {run.isPending ? "Starting..." : waiting ? `Run again in ${waitSeconds} s` : "Run balancer"}
      </button>
      {busyError ? (
        <p role="alert" className="mt-1.5 text-center text-[13.5px] text-bad-text" data-testid="run-busy">
          {busyError.message}
        </p>
      ) : runError ? (
        <RunError error={runError} tasks={tasks} />
      ) : (
        !waiting && (
          <p className="mt-1.5 text-center text-[13.5px] text-text-2">{reason({ validation, touched, problemCount })}</p>
        )
      )}
      {unit === "s" && (
        <p className="mt-1 text-center text-[12.5px] text-text-2" data-testid="unit-note">
          Server messages show times in minutes.
        </p>
      )}
    </div>
  );
}

// POST /runs refused the run (for example 422 validation_error or 429 rate_limited): message and details.
function RunError({ error, tasks }) {
  const details = error?.details ?? [];
  return (
    <div className="mt-1.5 text-[13.5px] text-bad-text" role="alert" data-testid="run-start-error">
      <p className="font-semibold">The run could not be started: {error?.message ?? GENERIC_ERROR}</p>
      {details.length > 0 && (
        <ul className="list-disc pl-5">
          {details.map((d, k) => (
            <li key={k}>
              {describePath(d?.field ?? "", tasks)}: {d?.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

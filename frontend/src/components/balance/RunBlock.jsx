import { describePath } from "../../lib/validationErrors.js";

// Why Run is disabled (or that it is ready), always shown under the button.
function reason({ validation, touched, problemCount }) {
  if (!touched) return "Fill in the form, or load the example, to run.";
  if (validation.status === "unavailable") return "Can't check the input right now";
  if (problemCount > 0) return problemCount === 1 ? "Fix the problem above to run." : "Fix the problems above to run.";
  if (validation.status === "waiting") return "Checking the input...";
  return "The input is valid.";
}

// The Run balancer button, and under it the reason or why POST /runs refused the run.
export default function RunBlock({ validation, touched, blocked, run, onRun, tasks }) {
  const problemCount = validation.errors.length;
  return (
    <div>
      <button
        className="mt-3.5 h-10 w-full rounded border border-teal bg-teal text-sm font-medium text-white disabled:border-[#CBD5DA] disabled:bg-[#EDF1F2] disabled:text-[#6E7D86]"
        disabled={blocked || run.isPending}
        onClick={onRun}
      >
        {run.isPending ? "Starting..." : "Run balancer"}
      </button>
      {run.isError ? (
        <RunError error={run.error} tasks={tasks} />
      ) : (
        <p className="mt-1.5 text-center text-[12.5px] text-text-2">{reason({ validation, touched, problemCount })}</p>
      )}
    </div>
  );
}

// POST /runs refused the run (for example 422 validation_error or 429 rate_limited): message and details.
function RunError({ error, tasks }) {
  const details = error?.details ?? [];
  return (
    <div className="mt-1.5 text-[12.5px] text-bad-text" role="alert" data-testid="run-start-error">
      <p className="font-semibold">The run could not be started: {error?.message ?? "Unknown error"}</p>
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

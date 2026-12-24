import { GENERIC_ERROR } from "../lib/messages.js";
import { describePath } from "../lib/validationErrors.js";
import RateLimitPanel from "./RateLimitPanel.jsx";
import Message from "./ui/Message.jsx";

// Why POST /runs did not start a run, next to the button that was clicked. waitSeconds > 0: the countdown of a 429
// rate_limited. error: any other refusal; a 422 lists its fields (tasks: the form's rows, for their names).
export default function StartProblem({ waitSeconds = 0, error, tasks = [], compact = false }) {
  if (waitSeconds > 0) return <RateLimitPanel seconds={waitSeconds} compact={compact} />;
  if (!error || error.code === "rate_limited") return null;
  if (error.code === "too_many_active_runs") {
    return (
      <Message title="The server is busy" compact={compact} data-testid="run-busy">
        {error.message}
      </Message>
    );
  }
  const details = error.details ?? [];
  return (
    <Message tone="error" title="The run could not be started" compact={compact} data-testid="run-start-error">
      {error.message ?? GENERIC_ERROR}
      {details.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {details.map((d, k) => (
            <li key={k}>
              {describePath(d?.field ?? "", tasks)}: {d?.message}
            </li>
          ))}
        </ul>
      )}
    </Message>
  );
}

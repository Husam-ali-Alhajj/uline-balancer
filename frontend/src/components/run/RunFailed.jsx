import { useNavigate } from "react-router-dom";
import { useCountdown } from "../../hooks/useCountdown.js";
import { BUSY_PAUSE_S, useStartRun } from "../../hooks/useStartRun.js";
import { errorText } from "../../lib/messages.js";
import { formFromRequest } from "../../lib/taskForm.js";
import { useBalanceStore } from "../../state/BalanceStore.jsx";
import Button from "../ui/Button.jsx";
import Message from "../ui/Message.jsx";

// "The run failed" (docs/design-v2/screens/06-states): the reason in plain words, its code under Details, then Edit input and
// Try again when this tab still holds the request that started the run; otherwise only a link back.
export default function RunFailed({ run }) {
  const navigate = useNavigate();
  const { runInputs, runUnit, setForm } = useBalanceStore();
  const body = runInputs[run?.run_id];
  const unit = runUnit(run?.run_id);
  const [waitSeconds, startWait] = useCountdown();
  const [busySeconds, startBusy] = useCountdown(); // 429 too_many_active_runs: a short pause, no panel
  const retry = useStartRun({ onRateLimited: startWait, onBusy: () => startBusy(BUSY_PAUSE_S) });
  const retryError = retry.isError && retry.error?.code !== "rate_limited" ? retry.error : null;

  const editInput = () => {
    setForm(formFromRequest(body, unit));
    navigate("/balance");
  };

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <Message
        tone="error"
        title="The run did not finish"
        data-testid="run-failed"
        details={
          run?.error?.code && (
            <>
              Code: <span className="font-bold">{run.error.code}</span>
            </>
          )
        }
        actions={
          body ? (
            <>
              <Button onClick={editInput}>Edit input</Button>
              <Button
                variant="primary"
                disabled={retry.isPending || waitSeconds > 0 || busySeconds > 0}
                onClick={() => retry.mutate({ body, unit })}
              >
                {retry.isPending ? "Starting..." : "Try again"}
              </Button>
            </>
          ) : (
            <Button to="/balance">Back to Balance a line</Button>
          )
        }
      >
        {errorText(run?.error)}
      </Message>
      {retryError && <Message tone="error">{retryError.message}</Message>}
      {waitSeconds > 0 && (
        // Announced once; the seconds, which change every second, are not.
        <Message tone="warning" title="Too many runs" data-testid="rate-limit-panel">
          <span aria-live="off">
            You can run again in <span className="num font-mono">{waitSeconds}</span> s.
          </span>
        </Message>
      )}
    </div>
  );
}

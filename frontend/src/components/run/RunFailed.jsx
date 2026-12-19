import { Link, useNavigate } from "react-router-dom";
import { useCountdown } from "../../hooks/useCountdown.js";
import { BUSY_PAUSE_S, useStartRun } from "../../hooks/useStartRun.js";
import { formFromRequest } from "../../lib/taskForm.js";
import { useBalanceStore } from "../../state/BalanceStore.jsx";
import RateLimitPanel from "../RateLimitPanel.jsx";

const button = "inline-flex h-9 items-center rounded border px-3.5 text-sm font-medium disabled:opacity-50";

// "Run failed" from docs/design/design/States.dc.html: the server's message (and code), then Edit input and
// Try again when this tab still holds the request that started the run; otherwise only a link back.
export default function RunFailed({ run }) {
  const navigate = useNavigate();
  const { runInputs, setForm } = useBalanceStore();
  const body = runInputs[run?.run_id];
  const [waitSeconds, startWait] = useCountdown();
  const [busySeconds, startBusy] = useCountdown(); // 429 too_many_active_runs: a short pause, no panel
  const retry = useStartRun({ onRateLimited: startWait, onBusy: () => startBusy(BUSY_PAUSE_S) });
  const retryError = retry.isError && retry.error?.code !== "rate_limited" ? retry.error : null;

  const editInput = () => {
    setForm(formFromRequest(body));
    navigate("/balance");
  };

  return (
    <div className="flex max-w-xl flex-col gap-2.5">
      <div className="rounded border border-border bg-white px-3.5 py-3" role="alert" data-testid="run-failed">
        <div className="flex gap-2.5">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#BC514B"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="flex-none"
          >
            <path d="M12 4l9 16H3z" />
            <path d="M12 10v4M12 17v.5" />
          </svg>
          <div className="min-w-0">
            <div className="text-sm font-semibold">The run did not finish</div>
            <div className="mt-0.5 text-[13px] leading-normal text-text-2">
              {run?.error?.message ?? "No reason was given."}
            </div>
            {run?.error?.code && <div className="mt-0.5 font-mono text-xs text-text-2">{run.error.code}</div>}
            <div className="mt-3 flex gap-2">
              {body ? (
                <>
                  <button className={`${button} border-[#BFCBD1] bg-white`} onClick={editInput}>
                    Edit input
                  </button>
                  <button
                    className={`${button} border-teal bg-teal text-white`}
                    disabled={retry.isPending || waitSeconds > 0 || busySeconds > 0}
                    onClick={() => retry.mutate(body)}
                  >
                    {retry.isPending ? "Starting..." : "Try again"}
                  </button>
                </>
              ) : (
                <Link to="/balance" className={`${button} border-[#BFCBD1] bg-white`}>
                  Back to Balance a line
                </Link>
              )}
            </div>
            {retryError && <p className="mt-2 text-[13px] text-bad-text">{retryError.message}</p>}
          </div>
        </div>
      </div>
      {waitSeconds > 0 && <RateLimitPanel seconds={waitSeconds} />}
    </div>
  );
}

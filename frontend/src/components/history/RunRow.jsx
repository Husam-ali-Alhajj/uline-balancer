import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDeleteRun } from "../../hooks/useRunList.js";
import { listDate, num, pct } from "../../lib/format.js";

// One row of the History table (docs/design/History.dc.html), from a RunSummary (backend app/schemas/run.py):
// { run_id, title, status, created_at, task_count, num_stations, efficiency }. Clicking the row opens the run.
// Delete asks "Delete this run?" in a line under the row (no browser dialog); a refused delete (404, 409) shows the
// server's message there.
export const COLUMNS = 7;
export const runLabel = (run) => run.title || `Run ${String(run.run_id).slice(0, 8)}`;
const right = "num text-right font-mono text-[13px]";

export default function RunRow({ run }) {
  const navigate = useNavigate();
  const remove = useDeleteRun();
  const [confirming, setConfirming] = useState(false);
  const label = runLabel(run);
  const open = () => navigate(`/runs/${run.run_id}`);
  const succeeded = run.status === "succeeded";
  const showLine = confirming || remove.isError;
  // Busy from the click until the refetched list drops the row.
  const deleting = remove.isPending || remove.isSuccess;

  const cancel = () => {
    setConfirming(false);
    remove.reset();
  };

  return (
    <>
      <tr
        className={`cursor-pointer hover:bg-[#F5F8F8] ${showLine ? "[&>*]:border-b-0" : ""}`}
        data-run-id={run.run_id}
        onClick={open}
      >
        <th scope="row" className="text-left font-medium">
          <Link to={`/runs/${run.run_id}`} className="text-text hover:underline" onClick={(e) => e.stopPropagation()}>
            {label}
          </Link>
        </th>
        <td className={right}>{num(run.task_count)}</td>
        <td className={right}>{succeeded ? num(run.num_stations) : "–"}</td>
        <td className={right}>{succeeded ? pct(run.efficiency) : "–"}</td>
        <td className="text-[13px] text-text-2">{listDate(run.created_at)}</td>
        <td>
          <Status status={run.status} />
        </td>
        <td className="text-right">
          <button
            type="button"
            aria-label={`Delete run ${label}`}
            title="Delete"
            disabled={remove.isPending}
            onClick={(e) => {
              e.stopPropagation();
              setConfirming(true);
              remove.reset();
            }}
            className="inline-flex h-7 w-7 items-center justify-center rounded text-text-2 hover:bg-[#F6E3E2] hover:text-bad-text"
          >
            <TrashIcon />
          </button>
        </td>
      </tr>
      {showLine && (
        <tr className="bg-[#FBF4F3]" data-testid="delete-confirm">
          <td colSpan={COLUMNS} className="text-[13px]">
            <div className="flex flex-wrap items-center justify-end gap-3">
              {remove.isError ? (
                <span role="alert" className="mr-auto text-bad-text">
                  {remove.error?.message ?? "The run could not be deleted."}
                </span>
              ) : (
                <span className="mr-auto font-medium">Delete this run?</span>
              )}
              {!remove.isError && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => remove.mutate(run.run_id)}
                  className="h-[30px] rounded-[5px] border border-bad bg-bad px-3 text-[13px] font-medium text-white disabled:opacity-50"
                >
                  {deleting ? "Deleting..." : "Delete"}
                </button>
              )}
              <button
                type="button"
                disabled={deleting}
                onClick={cancel}
                className="h-[30px] rounded-[5px] border border-[#BFCBD1] bg-white px-3 text-[13px] font-medium disabled:opacity-50"
              >
                {remove.isError ? "Close" : "Cancel"}
              </button>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

// Status always has an icon and a word (tokens.txt).
const STATUS = {
  succeeded: { word: "Completed", text: "text-ok-text", stroke: "#278363", path: "M5 12.5l4.5 4.5L19 7.5" },
  failed: { word: "Failed", text: "text-bad-text", stroke: "#BC514B", path: "M6 6l12 12M18 6L6 18" },
  running: { word: "Running", text: "text-info-text", stroke: "#477DAB", path: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18" },
  queued: { word: "Queued", text: "text-text-2", stroke: "#5C6B74", path: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18" },
};

function Status({ status }) {
  const s = STATUS[status] ?? { ...STATUS.queued, word: status };
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] ${s.text}`} data-status={status}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={s.stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
        <path d={s.path} />
      </svg>
      {s.word}
    </span>
  );
}

function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />
    </svg>
  );
}

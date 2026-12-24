import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDeleteRun } from "../../hooks/useRunList.js";
import { listDate, num, pct, runTitle } from "../../lib/format.js";
import DeleteConfirm from "../DeleteConfirm.jsx";
import Button from "../ui/Button.jsx";
import Tag from "../ui/Tag.jsx";

// One row of the History table (docs/design-v2/screens/10-history), from a RunSummary (backend app/schemas/run.py):
// { run_id, title, status, created_at, task_count, num_stations, efficiency }. Clicking the row opens the run.
// Delete asks "Delete this run?" in a line under the row (no browser dialog); a refused delete (404, 409) shows the
// server's message there.
// ticked, onTick: the box for Compare, for completed runs only; full: two runs are ticked, so no other box can be.
export const COLUMNS = 8;
const STATUS = { queued: "Queued", running: "Running", succeeded: "Completed", failed: "Failed" };

export default function RunRow({ run, ticked, full, onTick }) {
  const navigate = useNavigate();
  const remove = useDeleteRun();
  const [confirming, setConfirming] = useState(false);
  const label = runTitle(run);
  const open = () => navigate(`/runs/${run.run_id}`);
  const succeeded = run.status === "succeeded";
  const noTick = !succeeded ? "Only completed runs can be compared" : full && !ticked ? "Two runs are ticked. Untick one first" : null;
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
        className={`cursor-pointer hover:bg-floor ${showLine ? "[&>*]:border-b-0" : ""}`}
        data-run-id={run.run_id}
        onClick={open}
      >
        <td className="!p-0" onClick={(e) => e.stopPropagation()}>
          {/* The label fills the cell, so a click beside the box ticks it too. */}
          <label className={`flex h-[46px] w-[38px] items-center pl-1 ${noTick ? "cursor-default" : "cursor-pointer"}`} title={noTick ?? "Compare this run"}>
            <input
              type="checkbox"
              className="h-[18px] w-[18px] accent-ink disabled:opacity-40"
              aria-label={`Compare ${label}, ${listDate(run.created_at)}`}
              checked={ticked}
              disabled={Boolean(noTick)}
              onChange={() => onTick(run.run_id)}
            />
          </label>
        </td>
        <th scope="row" className="!h-[47px]">
          <Link
            to={`/runs/${run.run_id}`}
            className="break-words font-serif text-[18px] font-semibold leading-6 underline decoration-1 underline-offset-4"
            onClick={(e) => e.stopPropagation()}
          >
            {label}
          </Link>
        </th>
        <td className="num">{num(run.task_count)}</td>
        <td className="num">{succeeded ? num(run.num_stations) : "–"}</td>
        <td className="num">{succeeded ? pct(run.efficiency) : "–"}</td>
        <td className="num text-ink-muted">{listDate(run.created_at)}</td>
        <td>
          <Tag tone={run.status === "failed" ? "red" : "ink"} data-status={run.status}>
            {STATUS[run.status] ?? run.status}
          </Tag>
        </td>
        <td className="!pr-0 !text-right">
          <Button
            variant="quiet"
            aria-label={`Delete run ${label}`}
            className="px-1 py-2 !text-[14px]"
            disabled={remove.isPending}
            onClick={(e) => {
              e.stopPropagation();
              setConfirming(true);
              remove.reset();
            }}
          >
            Delete
          </Button>
        </td>
      </tr>
      {showLine && (
        <tr>
          <td colSpan={COLUMNS} className="!pb-3 !pr-0 !text-right">
            <DeleteConfirm
              origin="100% 0"
              deleting={deleting}
              error={remove.isError ? remove.error : null}
              onDelete={() => remove.mutate(run.run_id)}
              onCancel={cancel}
            />
          </td>
        </tr>
      )}
    </>
  );
}

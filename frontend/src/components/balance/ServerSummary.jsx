import { useRef } from "react";
import { formatDuration } from "../../lib/format.js";
import { MAX_TASKS } from "../../lib/taskForm.js";
import { Receipt, ReceiptRow } from "../ui/Receipt.jsx";

// "Worked out as you type": minimum operators, cycle time and total work from POST /validate; children = problems
// and Run. While a change is checked the last numbers stay, faded. "–" while the input is invalid, and for any
// value that is not a finite number (the mock /validate does not validate and can answer null).
export default function ServerSummary({ validation, unit, taskCount, children }) {
  const last = useRef(null);
  const waiting = validation.status === "waiting";
  if (!waiting) last.current = validation.status === "valid" ? validation.instance : null;
  const instance = last.current;
  const minimum = instance?.min_stations;
  const faded = waiting ? "opacity-50" : "";
  return (
    <Receipt title="Worked out as you type" data-testid="instance-panel">
      <div className={`flex items-end gap-4 p-[18px] ${faded}`} data-metric="Minimum operators">
        <span className="num text-[86px] font-medium leading-[66px]">{Number.isFinite(minimum) ? minimum : "–"}</span>
        <span className="font-mono text-[14.5px] font-semibold leading-[21px]">
          {minimum === 1 ? "operator" : "operators"}
          <br />
          at least
        </span>
      </div>
      <div className={faded}>
        <ReceiptRow label="Cycle time">{formatDuration(instance?.cycle_time, unit)}</ReceiptRow>
        <ReceiptRow label="Total work">{formatDuration(instance?.total_work_content, unit)}</ReceiptRow>
      </div>
      <ReceiptRow label="Tasks">
        {taskCount} of {MAX_TASKS}
      </ReceiptRow>
      <div className="px-[18px] pb-5 pt-1.5">{children}</div>
    </Receipt>
  );
}

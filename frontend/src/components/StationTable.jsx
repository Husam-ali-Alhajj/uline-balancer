import { num, pct } from "../lib/format.js";
import { isOperatorSelected, onActivateKey } from "../lib/selection.js";

// The Operators table from docs/design/Result.dc.html: one row per operator (a backend station).
// Takes the run model's operators (src/lib/runModel.js). A row selects its operator (selection: RunPage).
const taskList = (tasks) => (tasks.length ? tasks.map((t) => `${t.name} ${num(t.time)} min`).join(", ") : "–");
const mono = "font-mono text-[13px]";
const right = `num text-right ${mono}`;

// report: the PDF report's form (ReportPage): the table alone, without the Flags column (as the Report board),
// and rows that cannot be selected.
export default function StationTable({ operators, selection, onSelect, report = false }) {
  return (
    <section className={report ? "min-w-0" : "min-w-0 rounded-lg border border-border bg-white"}>
      {!report && (
        <div className="flex items-baseline justify-between gap-3 px-4 pb-2 pt-3.5">
          <h2 className="text-sm font-semibold">Operators</h2>
          <span className="text-[12.5px] text-text-2">Select a row to highlight its operator and workstations in the diagram</span>
        </div>
      )}
      <table className={`data-table ${report ? "report-table" : ""}`} data-testid="station-table">
        <thead>
          <tr>
            <th scope="col" className="w-[9%] text-left">Operator</th>
            <th scope="col" className="w-[26%] text-left">Front side</th>
            <th scope="col" className="w-[26%] text-left">Back side</th>
            <th scope="col" className="w-[9%] text-right">Work (min)</th>
            <th scope="col" className="w-[9%] text-right">Idle (min)</th>
            <th scope="col" className="w-[8%] text-right">Load</th>
            {!report && <th scope="col" className="w-[13%] text-left">Flags</th>}
          </tr>
        </thead>
        <tbody>
          {operators.map((op) => {
            const selected = isOperatorSelected(selection, op.n);
            const select = () => onSelect?.({ operator: op.n });
            return (
            <tr
              key={op.n}
              data-operator={op.label}
              {...(report
                ? {}
                : {
                    tabIndex: 0,
                    "aria-current": selected ? "true" : undefined,
                    className: `cursor-pointer ${selected ? "bg-sel" : "hover:bg-[#F5F8F8]"}`,
                    onClick: select,
                    onKeyDown: onActivateKey(select),
                  })}
            >
              <th scope="row" className="text-left font-mono font-semibold">{op.label}</th>
              <td className={mono}>{taskList(op.front)}</td>
              <td className={mono}>{taskList(op.back)}</td>
              <td className={right}>{num(op.work)}</td>
              <td className={right}>{num(op.idle)}</td>
              <td className={`${right} font-semibold`}>{pct(op.loadPct)}</td>
              {!report && (
                <td className="space-x-1 whitespace-nowrap">
                  {op.isBottleneck && <Flag className="bg-[#F6E3E2] text-bad-text">Bottleneck</Flag>}
                  {op.isHighIdle && <Flag className="bg-[#F7EBD8] text-warn-text">High idle</Flag>}
                </td>
              )}
            </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function Flag({ className, children }) {
  return <span className={`rounded px-2 py-0.5 text-xs font-semibold ${className}`}>{children}</span>;
}

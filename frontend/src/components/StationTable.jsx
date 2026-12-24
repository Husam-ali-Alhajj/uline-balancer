import { durationNumber, formatDuration, pct } from "../lib/format.js";
import { OperatorFlags } from "./OperatorFlags.jsx";
import { isOperatorSelected, onActivateKey } from "../lib/selection.js";

// The Operators table from docs/design/Result.dc.html: one row per operator (a backend station).
// Takes the run model's operators (src/lib/runModel.js). A row selects its operator (selection: RunPage).
const taskList = (tasks, unit) => (tasks.length ? tasks.map((t) => `${t.name} ${formatDuration(t.time, unit)}`).join(", ") : "–");
const mono = "font-mono text-[14px]";
const right = `num text-right ${mono}`;

// report: the PDF report's form (ReportPage): the table alone, with smaller flags and rows that cannot be selected.
export default function StationTable({ operators, selection, onSelect, unit = "min", report = false }) {
  const side = report ? "w-[28%]" : "w-[26%]"; // the report keeps the task lists wide, so they wrap less
  return (
    <section className={report ? "min-w-0" : "min-w-0 card rounded-lg border border-border bg-white"}>
      {!report && (
        <div className="flex items-baseline justify-between gap-3 px-5 pb-2.5 pt-4">
          <h2 className="text-sm font-semibold">Operators</h2>
          <span className="text-[13.5px] text-text-2">Select a row to highlight its operator and workstations in the diagram</span>
        </div>
      )}
      <table className={`data-table ${report ? "report-table" : ""}`} data-testid="station-table">
        <thead>
          <tr>
            <th scope="col" className="w-[9%] text-left">Operator</th>
            <th scope="col" className={`${side} text-left`}>Front side</th>
            <th scope="col" className={`${side} text-left`}>Back side</th>
            <th scope="col" className="w-[9%] text-right">Work ({unit})</th>
            <th scope="col" className="w-[9%] text-right">Idle ({unit})</th>
            <th scope="col" className="w-[8%] text-right">Load</th>
            <th scope="col" className={`${report ? "w-[12%]" : "w-[13%]"} text-left`}>Flags</th>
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
              <td className={mono}>{taskList(op.front, unit)}</td>
              <td className={mono}>{taskList(op.back, unit)}</td>
              <td className={right}>{durationNumber(op.work, unit)}</td>
              <td className={right}>{durationNumber(op.idle, unit)}</td>
              <td className={`${right} font-semibold`}>{pct(op.loadPct)}</td>
              <td><OperatorFlags operator={op} small={report} /></td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

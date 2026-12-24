import { durationNumber, formatDuration, pct } from "../lib/format.js";
import { OperatorFlags } from "./OperatorFlags.jsx";

// The PDF report's Operators table (ReportPage): one row per operator (a backend station), from the run model.
// The result page shows this as components/run/LoadChart.jsx and TasksTable.jsx.
const taskList = (tasks, unit) => (tasks.length ? tasks.map((t) => `${t.name} ${formatDuration(t.time, unit)}`).join(", ") : "–");
const mono = "font-mono text-[14px]";
const right = `num text-right ${mono}`;

export default function StationTable({ operators, unit = "min" }) {
  return (
    <section className="min-w-0">
      <table className="data-table report-table" data-testid="station-table">
        <thead>
          <tr>
            <th scope="col" className="w-[9%] text-left">Operator</th>
            <th scope="col" className="w-[28%] text-left">Front side</th>
            <th scope="col" className="w-[28%] text-left">Back side</th>
            <th scope="col" className="w-[9%] text-right">Work ({unit})</th>
            <th scope="col" className="w-[9%] text-right">Idle ({unit})</th>
            <th scope="col" className="w-[8%] text-right">Load</th>
            <th scope="col" className="w-[12%] text-left">Flags</th>
          </tr>
        </thead>
        <tbody>
          {operators.map((op) => (
            <tr key={op.n} data-operator={op.label}>
              <th scope="row" className="text-left font-mono font-semibold">{op.label}</th>
              <td className={mono}>{taskList(op.front, unit)}</td>
              <td className={mono}>{taskList(op.back, unit)}</td>
              <td className={right}>{durationNumber(op.work, unit)}</td>
              <td className={right}>{durationNumber(op.idle, unit)}</td>
              <td className={`${right} font-semibold`}>{pct(op.loadPct)}</td>
              <td><OperatorFlags operator={op} small /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

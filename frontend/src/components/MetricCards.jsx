import { min, num, pct } from "../lib/format.js";
import CountUp from "./CountUp.jsx";

// The metrics strip from docs/design/Result.dc.html. Takes the run model (src/lib/runModel.js).
// report: the PDF report's Summary (docs/design/Report.dc.html): smaller numbers and only the board's four rows
// (balance delay, cycle time, total idle time, smoothness), so the diagram has room on page 1.
export default function MetricCards({ model, report = false }) {
  const { metrics } = model;
  const rows = [
    { label: "Balance delay", value: pct(metrics.balance_delay) },
    ...(report ? [{ label: "Cycle time", value: min(model.cycleTime) }] : []),
    { label: "Total idle time", value: min(metrics.total_idle_time) },
    { label: "Smoothness index", value: num(metrics.smoothness_index) },
  ];
  // Optional in the contract: in the model only when the result has them.
  if (!report && "idle_time_variation" in metrics) rows.push({ label: "Idle-time variation", value: num(metrics.idle_time_variation) });
  if (!report && "gap_to_minimum" in metrics) rows.push({ label: "Gap to minimum", value: pct(metrics.gap_to_minimum) });
  // metrics.workers: the count used (the user's Workers value, or the suggestion) and the suggestion (one per operator).
  const workers = metrics.workers;
  if (!report && Number.isFinite(workers?.count)) {
    const differs = Number.isFinite(workers.suggested) && workers.suggested !== workers.count;
    rows.push(
      differs
        ? { label: "Workers available", value: `${workers.count} (${workers.suggested} needed)` }
        : { label: "Workers", value: String(workers.count) },
    );
  }

  return (
    <section
      className={`grid grid-cols-[1fr_1fr_2.2fr] bg-white ${
        report ? "rounded border border-[#BFCBD1]" : "rounded-lg border border-border"
      }`}
      data-testid="metric-cards"
    >
      <BigMetric
        label="Operators"
        value={model.operators.length}
        note={`${model.workstations} workstations, minimum ${model.minStations ?? "–"}`}
        report={report}
      />
      <BigMetric
        label="Efficiency"
        value={pct(metrics.efficiency)}
        note={`${min(model.totalWork)} of ${min(model.operators.length * model.cycleTime)}`}
        divider
        report={report}
      />
      <div
        className={`grid grid-cols-2 content-center border-l border-border ${
          report ? "gap-x-[18px] px-3.5 py-2" : "gap-x-7 px-6 py-4"
        }`}
      >
        {rows.map(({ label, value }) => (
          <div
            key={label}
            className={`flex items-baseline justify-between border-b border-border ${report ? "py-1" : "py-1.5"}`}
            data-metric={label}
          >
            <span className={`${report ? "text-[12.5px]" : "text-[14px]"} text-text-2`}>{label}</span>
            <span className={`num font-mono font-semibold ${report ? "text-[12.5px]" : "text-sm"}`}>{report ? value : <CountUp value={value} />}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function BigMetric({ label, value, note, divider = false, report = false }) {
  return (
    <div className={`${report ? "px-3.5 py-2.5" : "px-6 py-5"} ${divider ? "border-l border-border" : ""}`} data-metric={label}>
      <div className={`${report ? "text-[11.5px]" : "text-[14px]"} text-text-2`}>{label}</div>
      <div
        className={`num font-semibold leading-[1.1] ${report ? "text-[30px]" : "mt-1 text-[46px] tracking-[-0.02em]"}`}
      >
        {report ? value : <CountUp value={value} />}
      </div>
      <div className={`${report ? "text-[11.5px]" : "mt-1 text-[13.5px]"} text-text-2`}>{note}</div>
    </div>
  );
}

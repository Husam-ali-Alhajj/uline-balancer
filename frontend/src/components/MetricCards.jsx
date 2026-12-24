import { formatDuration, pct } from "../lib/format.js";

// The Summary strip of the PDF report (docs/design/Report.dc.html), also on the Dashboard's example. Takes the run
// model (src/lib/runModel.js). The result page has its own: components/run/ResultReceipt.jsx.
// unit: "min" or "s", how times are shown (the smoothness index is a time too).
export default function MetricCards({ model, unit = "min" }) {
  const { metrics } = model;
  const rows = [
    { label: "Balance delay", value: pct(metrics.balance_delay) },
    { label: "Cycle time", value: formatDuration(model.cycleTime, unit) },
    { label: "Total idle time", value: formatDuration(metrics.total_idle_time, unit) },
    { label: "Smoothness index", value: formatDuration(metrics.smoothness_index, unit) },
  ];

  return (
    <section className="grid grid-cols-[1fr_1fr_2.4fr] rounded border border-[#BFCBD1] bg-white" data-testid="metric-cards">
      <BigMetric
        label="Operators"
        value={model.operators.length}
        note={`${model.workstations} workstations, minimum ${model.minStations ?? "–"}`}
      />
      <BigMetric
        label="Efficiency"
        value={pct(metrics.efficiency)}
        note={`${formatDuration(model.totalWork, unit)} of ${formatDuration(model.operators.length * model.cycleTime, unit)}`}
        divider
      />
      <div className="grid grid-cols-[1fr_1.15fr] content-center gap-x-3 border-l border-border px-3 py-2">
        {rows.map(({ label, value }) => (
          <div key={label} className="flex items-baseline justify-between border-b border-border py-1" data-metric={label}>
            <span className="text-[12.5px] text-text-2">{label}</span>
            <span className="num font-mono text-[12.5px] font-semibold">{value}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function BigMetric({ label, value, note, divider = false }) {
  return (
    <div className={`px-3.5 py-2.5 ${divider ? "border-l border-border" : ""}`} data-metric={label}>
      <div className="text-[11.5px] text-text-2">{label}</div>
      <div className="num text-[30px] font-semibold leading-[1.1]">{value}</div>
      <div className="text-[11.5px] text-text-2">{note}</div>
    </div>
  );
}

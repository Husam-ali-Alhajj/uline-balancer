import { min, num, pct } from "../lib/format.js";

// The metrics strip from docs/design/Result.dc.html. Takes the run model (src/lib/runModel.js).
export default function MetricCards({ model }) {
  const { metrics } = model;
  const rows = [
    { label: "Balance delay", value: pct(metrics.balance_delay) },
    { label: "Total idle time", value: min(metrics.total_idle_time) },
    { label: "Smoothness index", value: num(metrics.smoothness_index) },
  ];
  // Optional in the contract: in the model only when the result has them.
  if ("idle_time_variation" in metrics) rows.push({ label: "Idle-time variation", value: num(metrics.idle_time_variation) });
  if ("gap_to_minimum" in metrics) rows.push({ label: "Gap to minimum", value: pct(metrics.gap_to_minimum) });
  // metrics.workers: the count used (the user's Workers value, or the suggestion) and the suggestion (one per operator).
  const workers = metrics.workers;
  if (Number.isFinite(workers?.count)) {
    const suggested = Number.isFinite(workers.suggested) && workers.suggested !== workers.count;
    rows.push({ label: "Workers", value: suggested ? `${workers.count} (suggested ${workers.suggested})` : String(workers.count) });
  }

  return (
    <section
      className="grid grid-cols-[1fr_1fr_2.2fr] rounded-lg border border-border bg-white"
      data-testid="metric-cards"
    >
      <BigMetric
        label="Operators"
        value={model.operators.length}
        note={`${model.workstations} workstations, minimum ${model.minStations ?? "–"}`}
      />
      <BigMetric
        label="Efficiency"
        value={pct(metrics.efficiency)}
        note={`${min(model.totalWork)} of ${min(model.operators.length * model.cycleTime)}`}
        divider
      />
      <div className="grid grid-cols-2 content-center gap-x-7 border-l border-border px-5 py-3">
        {rows.map(({ label, value }) => (
          <div
            key={label}
            className="flex items-baseline justify-between border-b border-border py-1.5"
            data-metric={label}
          >
            <span className="text-[13px] text-text-2">{label}</span>
            <span className="num font-mono text-sm font-semibold">{value}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function BigMetric({ label, value, note, divider = false }) {
  return (
    <div className={`px-5 py-4 ${divider ? "border-l border-border" : ""}`} data-metric={label}>
      <div className="text-[12.5px] text-text-2">{label}</div>
      <div className="num mt-1 text-[38px] font-semibold leading-[1.1] tracking-[-0.02em]">{value}</div>
      <div className="mt-1 text-[12.5px] text-text-2">{note}</div>
    </div>
  );
}

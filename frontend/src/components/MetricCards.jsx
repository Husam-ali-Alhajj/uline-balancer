// Result metrics (contracts/run_result.schema.json). Numbers are rounded for display only.
const fixed = (value, digits) => (Number.isFinite(value) ? value.toFixed(digits) : "–");
const minutes = (value) => (Number.isFinite(value) ? `${value.toFixed(2)} min` : "–");
const percent = (fraction) => (Number.isFinite(fraction) ? `${(fraction * 100).toFixed(1)}%` : "–");
const present = (value) => value !== null && value !== undefined;

export default function MetricCards({ instance, metrics, solution }) {
  const cards = [
    { label: "Operators", value: solution?.num_stations ?? "–", note: `minimum ${instance?.min_stations ?? "–"}` },
    { label: "Cycle time", value: minutes(instance?.cycle_time) },
    { label: "Total work content", value: minutes(instance?.total_work_content) },
    { label: "Efficiency", value: percent(metrics?.efficiency) },
    { label: "Balance delay", value: percent(metrics?.balance_delay) },
    { label: "Total idle time", value: minutes(metrics?.total_idle_time) },
    { label: "Smoothness index", value: fixed(metrics?.smoothness_index, 2), note: "lower is smoother" },
    {
      label: "Workers",
      value: metrics?.workers?.count ?? "–",
      note: `suggested ${metrics?.workers?.suggested ?? "–"}`,
    },
  ];
  // Optional in the contract: shown only when the result has them.
  if (present(metrics?.idle_time_variation)) {
    cards.push({ label: "Idle-time variation", value: fixed(metrics.idle_time_variation, 2), note: "lower is smoother" });
  }
  if (present(metrics?.gap_to_minimum)) {
    cards.push({ label: "Gap to minimum", value: percent(metrics.gap_to_minimum) });
  }

  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="metric-cards">
      {cards.map(({ label, value, note }) => (
        <div key={label} className="rounded border bg-white p-3" data-metric={label}>
          <div className="text-xs uppercase text-slate-500">{label}</div>
          <div className="text-lg font-semibold">{value}</div>
          {note && <div className="text-xs text-slate-500">{note}</div>}
        </div>
      ))}
    </section>
  );
}

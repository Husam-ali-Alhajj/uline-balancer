// One row per operator (a "station" in contracts/run_result.schema.json, solution.stations), shown as W1, W2...
// Numbers are rounded for display only.
const minutes = (value) => (Number.isFinite(value) ? value.toFixed(2) : "–");
const percent = (fraction) => (Number.isFinite(fraction) ? `${(fraction * 100).toFixed(1)}%` : "–");

export default function StationTable({ stations, cycleTime, bottlenecks, highIdle }) {
  return (
    <section className="rounded border bg-white p-4">
      <h2 className="mb-2 font-semibold">Operators</h2>
      <table className="w-full border-collapse text-sm" data-testid="station-table">
        <thead>
          <tr className="border-b border-slate-300 text-left text-slate-600">
            <th className="py-2 pr-4">Operator</th>
            <th className="py-2 pr-4">Tasks</th>
            <th className="py-2 pr-4">Load / cycle time (min)</th>
            <th className="py-2 pr-4">Idle (min)</th>
            <th className="py-2 pr-4">Utilization</th>
            <th className="py-2">Flags</th>
          </tr>
        </thead>
        <tbody>
          {(stations ?? []).map((station) => (
            <tr key={station?.index} className="border-b border-slate-200">
              <td className="py-2 pr-4 font-mono">W{station?.index ?? "–"}</td>
              <td className="py-2 pr-4">{(station?.tasks ?? []).map((t) => t?.name).join(", ")}</td>
              <td className="py-2 pr-4">
                {minutes(station?.load)} / {minutes(cycleTime)}
              </td>
              <td className="py-2 pr-4">{minutes(station?.idle)}</td>
              <td className="py-2 pr-4">{percent(station?.utilization)}</td>
              <td className="space-x-1 py-2">
                {bottlenecks?.includes(station?.index) && (
                  <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">Bottleneck</span>
                )}
                {highIdle?.includes(station?.index) && (
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">High idle</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

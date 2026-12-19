// "Calculated on the server as you type": cycle time, minimum operators and total work from POST /validate.
// "–" while the input is invalid or being checked, and for any value that is not a finite number (the mock
// /validate does not validate and can answer null).
const minutes = (value) => (Number.isFinite(value) ? `${value.toFixed(2)} min` : "–");
const count = (value) => (Number.isFinite(value) ? String(value) : "–");

export default function ServerSummary({ validation }) {
  const instance = validation.status === "valid" ? validation.instance : null;
  const rows = [
    ["Cycle time", minutes(instance?.cycle_time)],
    ["Minimum operators", count(instance?.min_stations)],
    ["Total work", minutes(instance?.total_work_content)],
  ];
  return (
    <div className="mt-1 rounded bg-bg px-3 pb-0.5 pt-2" data-testid="instance-panel">
      <div className="mb-0.5 text-xs text-text-2">Calculated on the server as you type</div>
      {rows.map(([label, value], k) => (
        <div
          key={label}
          className={`flex items-baseline justify-between py-[7px]${k < rows.length - 1 ? " border-b border-border" : ""}`}
        >
          <span className="text-[13px] text-text-2">{label}</span>
          <span className="num font-mono text-[15px] font-semibold">{value}</span>
        </div>
      ))}
    </div>
  );
}

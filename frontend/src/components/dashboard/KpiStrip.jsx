import { pct } from "../../lib/format.js";
import { efficiencyStats, optimalCount, savedRunsLabel } from "../../lib/dashboard.js";
import { runLabel } from "../history/RunRow.jsx";

// The four KPIs of docs/design/Main.dc.html. runs: the loaded newest succeeded runs; listLength: GET /runs length.
// loading: the details are still coming, so the run-based numbers show placeholders.
export default function KpiStrip({ runs, listLength, loading }) {
  const stats = efficiencyStats(runs);
  const n = runs.length;
  const wait = loading && !n;
  return (
    <section className="grid grid-cols-[1.5fr_1fr_1fr_1fr] rounded-lg border border-border bg-white" data-testid="kpis">
      <Kpi
        label="Average efficiency"
        big
        value={wait ? null : stats ? pct(stats.average) : "–"}
        note={stats ? `Last ${n} ${n === 1 ? "run" : "runs"}, range ${pct(stats.min)} to ${pct(stats.max)}` : wait ? null : "No completed runs"}
        testId="kpi-average"
      />
      <Kpi label="Saved runs" value={savedRunsLabel(listLength)} note="Saved to your account" testId="kpi-saved" />
      <Kpi
        label="Best efficiency"
        value={wait ? null : stats ? pct(stats.best.model.metrics.efficiency) : "–"}
        note={stats ? `${runLabel(stats.best.summary)}, ${stats.best.model.taskCount} tasks` : null}
        testId="kpi-best"
      />
      <Kpi
        label="Optimal runs"
        value={wait ? null : `${optimalCount(runs)} of ${n}`}
        note={n ? `Operators equal to N_min, last ${n} ${n === 1 ? "run" : "runs"}` : null}
        testId="kpi-optimal"
      />
    </section>
  );
}

function Kpi({ label, value, note, big = false, testId }) {
  return (
    <div className="border-l border-border px-5 py-4 first:border-l-0" data-testid={testId}>
      <div className="text-[12.5px] text-text-2">{label}</div>
      {value === null ? (
        <div className={`mt-1.5 w-24 rounded bg-surf2 ${big ? "h-9" : "h-7"}`} aria-hidden="true" />
      ) : (
        <div
          className={`num mt-1 font-semibold leading-[1.15] tracking-[-0.02em] ${big ? "text-[36px]" : "text-[26px]"}`}
          data-value
        >
          {value}
        </div>
      )}
      {note && <div className="mt-1 text-[12.5px] text-text-2">{note}</div>}
    </div>
  );
}

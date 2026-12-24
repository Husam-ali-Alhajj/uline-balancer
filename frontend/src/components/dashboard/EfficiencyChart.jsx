import { useState } from "react";
import { chartRuns, efficiencyTicks } from "../../lib/dashboard.js";
import { listDate, pct, runTitle } from "../../lib/format.js";
import { useWidth } from "../../hooks/useWidth.js";
import { Section } from "../ui/Section.jsx";

// "Efficiency of your runs" (docs/design-v2/screens/08-dashboard-signed-in): the newest 12 completed runs of GET /runs,
// oldest on the left, the latest point filled. Pointing at the chart names the nearest run.
const [LEFT, TOP, BOTTOM, HEIGHT] = [58, 52, 262, 296];

export default function EfficiencyChart({ list }) {
  const [box, width] = useWidth();
  const [hover, setHover] = useState(null); // an index of runs
  const runs = chartRuns(list);
  const n = runs.length;
  if (!n) return null;

  const ticks = efficiencyTicks(runs);
  const right = width - 60;
  const last = n - 1;
  const x = (i) => (last ? LEFT + (i / last) * (right - 24 - LEFT) : (LEFT + right) / 2);
  const y = (percent) => BOTTOM - ((percent - ticks[0]) / (ticks.at(-1) - ticks[0])) * (BOTTOM - TOP);
  const points = runs.map((run, i) => [x(i), y(run.efficiency * 100)]);
  const point = (event) => {
    const at = event.clientX - event.currentTarget.getBoundingClientRect().left;
    setHover(last ? Math.min(last, Math.max(0, Math.round(((at - LEFT) / (right - 24 - LEFT)) * last))) : 0);
  };
  const shown = hover === null ? null : runs[Math.min(hover, last)];
  const latest = pct(runs[last].efficiency);
  return (
    <Section title="Efficiency of your runs" data-testid="efficiency-chart">
      <div ref={box} className="relative" style={{ height: HEIGHT }} onMouseMove={point} onMouseLeave={() => setHover(null)}>
        {width > 0 && (
          <svg
            role="img"
            aria-label={`Efficiency of the last ${n} completed ${n === 1 ? "run" : "runs"}. The latest is ${latest}.`}
            width={width}
            height={HEIGHT}
            className="block font-mono text-[14.5px] font-medium"
            fill="var(--ink-muted)"
          >
            {ticks.map((t, i) => (
              <g key={t}>
                <path d={`M${LEFT} ${y(t)}H${right}`} stroke={i ? "var(--rule)" : "var(--ink)"} strokeWidth={i ? 1 : 1.8} />
                <text x={LEFT - 12} y={y(t) + 5} textAnchor="end">{t}%</text>
              </g>
            ))}
            {last > 0 && <text x={LEFT} y={BOTTOM + 28}>oldest</text>}
            <text x={last ? right : x(0)} y={BOTTOM + 28} textAnchor={last ? "end" : "middle"}>latest</text>
            <path d={`M${points.map((p) => p.map((v) => v.toFixed(1)).join(" ")).join("L")}`} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" />
            {points.map(([cx, cy], i) => (
              <circle key={runs[i].run_id} cx={cx} cy={cy} r={i === hover ? 8 : 6} fill={i === last ? "var(--ink)" : "var(--paper)"} stroke="var(--ink)" strokeWidth="2.4" />
            ))}
          </svg>
        )}
        {shown && (
          <p
            className="pointer-events-none absolute right-[60px] top-0 max-w-[80%] truncate rounded-md border-[1.5px] border-ink bg-card px-3 py-1 font-mono text-[13.5px] font-medium"
            data-testid="efficiency-point"
          >
            <b>{pct(shown.efficiency)}</b> {runTitle(shown)}, {listDate(shown.created_at)}
          </p>
        )}
      </div>
    </Section>
  );
}

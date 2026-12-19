import { distanceBuckets } from "../../lib/dashboard.js";
import Card from "./Card.jsx";

// "Distance from the minimum" (docs/design/Main.dc.html): one bar split by share, then a row per group.
// A plain proportion bar, as on the board (no axes, so no chart library needed).
const COLORS = { optimal: "#087E78", one: "#8BA0AD", more: "#526574" };

export default function DistanceFromMin({ runs }) {
  const buckets = distanceBuckets(runs);
  const total = runs.length;
  const share = (count) => (total ? (count / total) * 100 : 0);

  return (
    <Card title="Distance from the minimum" note={`Last ${total} ${total === 1 ? "run" : "runs"}`} testId="distance-chart">
      <div className="px-4 pb-4 pt-1">
        <div className="mb-4 mt-1.5 flex h-3 gap-0.5 overflow-hidden rounded-sm bg-surf2" aria-hidden="true">
          {buckets.map((b) => b.count > 0 && <div key={b.key} style={{ width: `${share(b.count)}%`, background: COLORS[b.key] }} />)}
        </div>
        {buckets.map((b) => (
          <div key={b.key} className="flex h-[30px] items-center gap-2.5 border-t border-border text-[13.5px]" data-bucket={b.key}>
            <span className="h-2.5 w-2.5 flex-none" style={{ background: COLORS[b.key] }} />
            <span className="flex-1">{b.label}</span>
            <span className="num font-mono text-[13px]">{b.count}</span>
            <span className="num w-11 text-right font-mono text-[13px] text-text-2">{Math.round(share(b.count))}%</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

import { Link } from "react-router-dom";
import { listDate, pct, resolveUnit, runTitle } from "../../lib/format.js";
import OperatorLoadChart from "../OperatorLoadChart.jsx";
import Card from "./Card.jsx";

// "Latest run" (docs/design/Main.dc.html): the newest succeeded run, its operator load (the result page's chart,
// small and without its card) and a link to the result.
export default function LatestRunCard({ run }) {
  const { summary, model } = run;
  const n = model.operators.length;
  return (
    <Card title="Latest run" note="Operator load, against the cycle time" testId="latest-run">
      <div className="px-5 pb-4 pt-1">
        <div className="text-[14.5px] font-medium">{runTitle(summary)}</div>
        <div className="mb-2 mt-0.5 text-[13.5px] text-text-2">
          {listDate(summary.created_at)}. {n} {n === 1 ? "operator" : "operators"}, {model.workstations} workstations,
          Minimum {model.minStations}, efficiency {pct(model.metrics.efficiency)}.
        </div>
        <OperatorLoadChart model={model} unit={resolveUnit("auto", model.cycleTime)} height={200} bare />
        <Link
          to={`/runs/${summary.run_id}`}
          className="mt-3 inline-flex items-center gap-1 text-[14.5px] font-medium text-teal hover:underline"
        >
          Open result
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </Link>
      </div>
    </Card>
  );
}

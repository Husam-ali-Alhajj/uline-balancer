import { Link, useNavigate } from "react-router-dom";
import { listDate, num, pct, runTitle } from "../../lib/format.js";
import { Status } from "../history/RunRow.jsx";
import Card, { SkeletonRows } from "./Card.jsx";

// "Recent runs" (docs/design/Main.dc.html): the newest 5 of GET /runs, with N_min from the loaded details
// ("–" when a run has no loaded result). Clicking a row opens the run.
export const RECENT_ROWS = 5;
const right = "num text-right font-mono text-[14px]";

export default function RecentRuns({ list, modelsById, loadingDetails }) {
  const navigate = useNavigate();
  const rows = list.slice(0, RECENT_ROWS);
  const viewAll = (
    <Link to="/history" className="font-medium text-teal hover:underline">
      View all
    </Link>
  );

  return (
    <Card title="Recent runs" note={viewAll} testId="recent-runs">
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col" className="w-[29%] text-left">Run</th>
            <th scope="col" className="w-[9%] text-right">Tasks</th>
            <th scope="col" className="w-[11%] text-right">Operators</th>
            <th scope="col" className="w-[9%] text-right">Minimum</th>
            <th scope="col" className="w-[12%] text-right">Efficiency</th>
            <th scope="col" className="w-[16%] text-left">Date</th>
            <th scope="col" className="w-[14%] text-left">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((run) => {
            const succeeded = run.status === "succeeded";
            const model = modelsById[run.run_id];
            return (
              <tr key={run.run_id} className="cursor-pointer hover:bg-[#F5F8F8]" data-run-id={run.run_id} onClick={() => navigate(`/runs/${run.run_id}`)}>
                <th scope="row" className="text-left font-medium">
                  <Link to={`/runs/${run.run_id}`} className="text-text hover:underline" onClick={(e) => e.stopPropagation()}>
                    {runTitle(run)}
                  </Link>
                </th>
                <td className={right}>{num(run.task_count)}</td>
                <td className={right}>{succeeded ? num(run.num_stations) : "–"}</td>
                <td className={right} data-nmin>
                  {model ? num(model.minStations) : succeeded && loadingDetails ? <Placeholder /> : "–"}
                </td>
                <td className={right}>{succeeded ? pct(run.efficiency) : "–"}</td>
                <td className="text-[14px] text-text-2">{listDate(run.created_at)}</td>
                <td>
                  <Status status={run.status} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!rows.length && <SkeletonRows rows={3} className="p-4" />}
    </Card>
  );
}

function Placeholder() {
  return <span className="inline-block skeleton h-3 w-5 rounded align-middle" aria-hidden="true" />;
}

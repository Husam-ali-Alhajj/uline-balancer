import { Link } from "react-router-dom";
import { listDate, num, pct, runTitle } from "../../lib/format.js";
import Button from "../ui/Button.jsx";
import { DataTable } from "../ui/DataTable.jsx";
import { Section } from "../ui/Section.jsx";
import Tag from "../ui/Tag.jsx";

// "Recent runs" (docs/design-v2/screens/08-dashboard-signed-in): the newest 5 of GET /runs. A run without a result has its
// status next to its name and "–" for its numbers.
export const RECENT_ROWS = 5;
const STATUS = { queued: "Queued", running: "Running", failed: "Failed" };
const COLUMNS = [
  { label: "Run", className: "w-[42%]" },
  { label: "Tasks", className: "w-[10%]" },
  { label: "Operators", className: "w-[14%]" },
  { label: "Efficiency", className: "w-[14%]" },
  { label: "When", className: "w-[20%]" },
];

export default function RecentRuns({ list }) {
  return (
    <Section title="Recent runs" aside={<Button variant="quiet" to="/history">All runs</Button>} data-testid="recent-runs">
      <DataTable columns={COLUMNS}>
        {list.slice(0, RECENT_ROWS).map((run) => {
          const done = run.status === "succeeded";
          return (
            <tr key={run.run_id} data-run-id={run.run_id}>
              <td className="!h-[47px]">
                <Link to={`/runs/${run.run_id}`} className="break-words font-serif text-[18px] font-semibold leading-6 underline decoration-1 underline-offset-4">
                  {runTitle(run)}
                </Link>
                {STATUS[run.status] && (
                  <span className="ml-3">
                    <Tag tone={run.status === "failed" ? "red" : "ink"}>{STATUS[run.status]}</Tag>
                  </span>
                )}
              </td>
              <td className="num">{num(run.task_count)}</td>
              <td className="num">{done ? num(run.num_stations) : "–"}</td>
              <td className="num">{done ? pct(run.efficiency) : "–"}</td>
              <td className="num text-ink-muted">{listDate(run.created_at)}</td>
            </tr>
          );
        })}
      </DataTable>
    </Section>
  );
}

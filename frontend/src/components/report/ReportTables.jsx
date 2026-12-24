import { formatDuration } from "../../lib/format.js";
import { hatchPath } from "../../lib/hatch.js";
import { toStations } from "../../lib/lineScene.js";
import { LoadLegend } from "../OperatorFlags.jsx";
import { taskRows } from "../run/TasksTable.jsx";
import { DataTable } from "../ui/DataTable.jsx";
import { Section } from "../ui/Section.jsx";

// The PDF report's tables (docs/design-v2/print). A long list is split into tables next to each other; a table that
// still does not fit goes on on the next page, with its header again (src/index.css, .report).
const split = (rows, parts) => {
  const size = Math.ceil(rows.length / parts);
  return Array.from({ length: parts }, (_, i) => rows.slice(i * size, (i + 1) * size)).filter((part) => part.length);
};

const COLUMN_GRID = ["", "", "grid grid-cols-2 gap-10", "grid grid-cols-3 gap-9"];
const Columns = ({ rows, parts, children }) => <div className={`items-start ${COLUMN_GRID[parts]}`}>{split(rows, parts).map(children)}</div>;

// The load of every operator: its stations and tasks on each side, its work, and a bar (dark is work, hatched is idle).
// barWidth: px. parts: tables next to each other.
export function ReportOperators({ model, unit, parts, barWidth }) {
  const { stations } = toStations(model.operators);
  const side = (op, name) => {
    const station = stations.find((s) => s.n === op.n && s.side === name);
    if (!station) return null;
    return (
      <>
        <b>{station.id}</b> <span className="text-ink-muted">{station.tasks.map((t) => t.name).join(", ")}</span>
      </>
    );
  };
  const columns = [
    { label: "", className: "w-[44px]" },
    { label: "Front" },
    { label: "Back" },
    { label: "Work", className: "w-[88px]" },
    { label: "Load", style: { width: barWidth + 14 } },
    { label: "", className: "w-[42px]" },
  ];
  return (
    <Section
      title="Operator load"
      note={`A full bar is the ${formatDuration(model.cycleTime, unit)} cycle. Hatched is idle time.`}
      data-testid="report-operators"
    >
      <Columns rows={model.operators} parts={parts}>
        {(part, i) => (
          <DataTable key={i} columns={columns}>
            {part.map((op) => (
              <tr key={op.n} data-operator={op.label}>
                <th scope="row" className="font-bold">{op.label}</th>
                <td className="break-words">{side(op, "front")}</td>
                <td className="break-words">{side(op, "back")}</td>
                <td className="num whitespace-nowrap">{formatDuration(op.work, unit)}</td>
                <td><Bar share={op.loadPct} width={barWidth} /></td>
                <td className="num !pr-0 !text-right">{Math.round((op.loadPct ?? 0) * 100)}%</td>
              </tr>
            ))}
          </DataTable>
        )}
      </Columns>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13.5px] empty:hidden">
        <LoadLegend operators={model.operators} />
      </div>
    </Section>
  );
}

const BAR_H = 16;
function Bar({ share, width }) {
  const work = Math.min(1, Math.max(0, share ?? 0)) * width;
  const idle = [[work, 0], [width, 0], [width, BAR_H], [work, BAR_H]];
  return (
    <svg width={width} height={BAR_H} aria-hidden="true" className="block">
      {width - work > 1 && <path d={hatchPath(idle, 4.5, -45)} stroke="var(--idle)" strokeWidth="1.2" />}
      <rect width={work} height={BAR_H} fill="var(--ink)" />
      <rect x="0.6" y="0.6" width={width - 1.2} height={BAR_H - 1.2} fill="none" stroke="var(--ink)" strokeWidth="1.2" />
    </svg>
  );
}

const TASK_LABELS = ["Task", "Time", "At", "By", "After"];
const TASK_WIDTHS = ["19%", "25%", "13%", "13%", undefined];
const LONG_NAME_WIDTHS = ["31%", "18%", "10%", "10%", undefined];

// Every task as entered, with its predecessors. Long names get a wider column, in at most two tables.
export function ReportTasks({ model, unit, relations, parts }) {
  const rows = taskRows(model, relations);
  const long = rows.some((row) => row.name.length > 6);
  const widths = long ? LONG_NAME_WIDTHS : TASK_WIDTHS;
  const columns = TASK_LABELS.map((label, i) => ({ label, style: { width: widths[i] } }));
  return (
    <Section title="Tasks" data-testid="report-tasks">
      <Columns rows={rows} parts={long ? Math.min(parts, 2) : parts}>
        {(part, i) => (
          <DataTable key={i} columns={columns}>
            {part.map((row) => (
              <tr key={row.name} data-task-row={row.name}>
                <th scope="row" className="break-words !font-serif !text-[16px] font-semibold">{row.name}</th>
                <td className="num whitespace-nowrap">{formatDuration(row.time, unit)}</td>
                <td>{row.station}</td>
                <td>W{row.n}</td>
                <td className="break-words">{row.after}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </Columns>
    </Section>
  );
}

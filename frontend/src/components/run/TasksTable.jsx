import { useState } from "react";
import { formatDuration } from "../../lib/format.js";
import { sceneMode, toStations } from "../../lib/lineScene.js";
import { isOperator } from "../../lib/selection.js";
import { OperatorHatch } from "../line/LineScene.jsx";
import Button from "../ui/Button.jsx";
import { DataTable, SelectableRow } from "../ui/DataTable.jsx";
import { Section } from "../ui/Section.jsx";

// Every task, in the order it was entered: its time, station (S#), operator (W#) and predecessors
// (docs/design-v2/screens/01 to 03). A row selects its task, the W# its operator; the other rows fade (selection, kept: RunPage).
// wide: two tables next to each other. Long lists start short, with a button for the rest.
const COLUMNS = ["Task", "Time", "At", "By", "After"].map((label, i) => ({ label, className: ["w-[22%]", "w-[24%]", "w-[13%]", "w-[17%]", ""][i] }));

export default function TasksTable({ model, unit, relations, selection, kept, onSelect, wide }) {
  const [open, setOpen] = useState(false);
  const rows = taskRows(model, relations);
  const small = sceneMode(model) === "small";
  const first = wide ? 16 : 6;
  const long = !small && rows.length > first;
  const shown = long && !open ? rows.slice(0, first) : rows;
  const half = Math.ceil(shown.length / 2);
  // Rows of the selection that are folded away are added at the end, so the visible rows never move.
  const picked = rows.slice(shown.length).filter((row) => kept?.tasks.has(row.name));
  const parts = wide ? [shown.slice(0, half), [...shown.slice(half), ...picked]] : [[...shown, ...picked]];

  return (
    <Section title="Tasks" data-testid="tasks-table">
      <div className={wide ? "grid grid-cols-2 items-start gap-14" : ""}>
        {parts.map((part, i) => (
          <DataTable key={i} columns={COLUMNS}>
            {part.map((row) => {
              const mine = selection?.operator === row.n;
              return (
                <SelectableRow
                  key={row.name}
                  data-task-row={row.name}
                  className={`line-part ${kept && !kept.tasks.has(row.name) ? "line-dim" : ""}`}
                  selected={mine || selection?.task === row.name}
                  onSelect={() => onSelect({ task: row.name })}
                >
                  <th scope="row" className="break-words font-serif text-[17px] font-semibold">{row.name}</th>
                  <td>{formatDuration(row.time, unit)}</td>
                  <td>{row.station}</td>
                  <td>
                    <button
                      type="button"
                      aria-pressed={isOperator(selection, row.n)}
                      aria-label={`Select operator W${row.n}`}
                      className="inline-flex items-center gap-2 rounded underline-offset-4 hover:underline"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect({ operator: row.n });
                      }}
                      onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()}
                    >
                      {small && <Swatch n={row.n} />}W{row.n}
                    </button>
                  </td>
                  <td className="break-words">{row.after}</td>
                </SelectableRow>
              );
            })}
          </DataTable>
        ))}
      </div>
      {long && (
        <Button className="mt-3.5" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Show fewer tasks" : `Show all ${rows.length} tasks`}
        </Button>
      )}
    </Section>
  );
}

// { name, time, station, n, after } per task, as entered. relations: taskRelations(run.input.tasks).
export function taskRows(model, relations) {
  const placed = new Map();
  for (const st of toStations(model.operators).stations) {
    for (const t of st.tasks) placed.set(t.name, { name: t.name, time: t.time, station: st.id, n: st.n });
  }
  const known = (relations?.order ?? []).filter((name) => placed.has(name));
  const rest = [...placed.keys()].filter((name) => !known.includes(name));
  return [...known, ...rest].map((name) => {
    const before = relations?.predecessors[name];
    return { ...placed.get(name), after: before ? before.join(", ") || "none" : "–" };
  });
}

// The operator's pattern in the drawing of a small line.
const Swatch = ({ n }) => (
  <svg width="16" height="16" aria-hidden="true" className="flex-none">
    <rect x="0.75" y="0.75" width="14.5" height="14.5" fill="var(--card)" />
    <OperatorHatch n={n} points={[[1, 1], [15, 1], [15, 15], [1, 15]]} />
    <rect x="0.75" y="0.75" width="14.5" height="14.5" fill="none" stroke="var(--ink)" strokeWidth="1.5" />
  </svg>
);

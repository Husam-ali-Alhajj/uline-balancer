import { durationNumber, formatDuration, pct } from "../../lib/format.js";
import { isOperatorSelected } from "../../lib/selection.js";
import { OperatorFlags } from "../OperatorFlags.jsx";
import { DataTable, SelectableRow } from "../ui/DataTable.jsx";
import LoadBar from "../ui/LoadBar.jsx";
import { Section } from "../ui/Section.jsx";

const taskList = (tasks, unit) => (tasks.length ? tasks.map((t) => `${t.name} ${formatDuration(t.time, unit)}`).join(", ") : "–");

// One row per operator (a backend station), from the run model. A row selects its operator (selection: RunPage).
export default function OperatorsTable({ operators, selection, onSelect, unit }) {
  return (
    <Section title="Operators" rule note="Select a row to highlight its operator and workstations in the diagram.">
      <DataTable
        data-testid="station-table"
        columns={[
          { label: "Operator", className: "w-[9%]" },
          { label: "Front side", className: "w-[25%]" },
          { label: "Back side", className: "w-[25%]" },
          { label: `Work (${unit})`, className: "w-[9%]" },
          { label: `Idle (${unit})`, className: "w-[9%]" },
          { label: "Load", className: "w-[13%]" },
          { label: "Flags" },
        ]}
      >
        {operators.map((op) => (
          <SelectableRow
            key={op.n}
            data-operator={op.label}
            selected={isOperatorSelected(selection, op.n)}
            onSelect={() => onSelect({ operator: op.n })}
          >
            <th scope="row" className="font-bold">{op.label}</th>
            <td>{taskList(op.front, unit)}</td>
            <td>{taskList(op.back, unit)}</td>
            <td>{durationNumber(op.work, unit)}</td>
            <td>{durationNumber(op.idle, unit)}</td>
            <td>
              <span className="flex items-center gap-2.5">
                <span className="w-[52px] flex-none font-bold">{pct(op.loadPct)}</span>
                <LoadBar share={op.loadPct} className="h-3.5 min-w-0 flex-1" />
              </span>
            </td>
            <td><OperatorFlags operator={op} /></td>
          </SelectableRow>
        ))}
      </DataTable>
    </Section>
  );
}

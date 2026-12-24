import { MAX_TASKS } from "../../lib/taskForm.js";
import FieldErrors from "./FieldErrors.jsx";
import TaskRow from "./TaskRow.jsx";

// The Tasks card of the board: header with the count and Load example, the Excel drop zone (importer), the table
// (the unit switch is in the Time column header), and Add task.
export default function TasksPanel({
  tasks,
  unit,
  onUnit,
  errors,
  cellErrors,
  focusId,
  importer,
  onLoadExample,
  onChange,
  onAdd,
  onRemove,
}) {
  const full = tasks.length >= MAX_TASKS;
  return (
    <section className="min-w-0 card rounded-lg border border-border bg-white">
      <div className="flex items-baseline justify-between gap-3 px-5 pb-2.5 pt-4">
        <h2 className="text-sm font-semibold">Tasks</h2>
        <span className="text-[13.5px] text-text-2">
          {tasks.length} of {MAX_TASKS} tasks &nbsp;·&nbsp;{" "}
          <button className="font-medium text-teal underline" onClick={onLoadExample}>
            Load example
          </button>
        </span>
      </div>

      {importer}

      {errors.table.length > 0 && (
        <div className="px-5 pb-2">
          <FieldErrors messages={errors.table} />
        </div>
      )}

      <table className="data-table">
        <thead>
          <tr>
            <th scope="col" className="w-[6%] text-right">
              #
            </th>
            <th scope="col" className="w-[18%] text-left">
              Task
            </th>
            <th scope="col" className="w-[24%] pr-[22px]">
              <UnitToggle unit={unit} onUnit={onUnit} />
            </th>
            <th scope="col" className="text-left">
              Predecessors
            </th>
            <th scope="col" className="w-[8%]">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task, i) => (
            <TaskRow
              key={task.id}
              index={i}
              task={task}
              unit={unit}
              cellErrors={cellErrors}
              autoFocus={task.id === focusId}
              onChange={(key, value) => onChange(task.id, key, value)}
              onRemove={() => onRemove(task.id)}
              onEnter={onAdd}
            />
          ))}
        </tbody>
      </table>

      <div className="flex items-center justify-between border-t border-border px-5 py-2.5">
        <button
          className="inline-flex h-8 items-center gap-1.5 text-[14.5px] font-medium text-teal disabled:opacity-50"
          disabled={full}
          onClick={onAdd}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#087E78"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          Add task
        </button>
        <span className="text-[13.5px] text-text-2">
          {full ? `${MAX_TASKS} tasks is the maximum.` : "Tab moves between cells. Enter adds a row."}
        </span>
      </div>
    </section>
  );
}

// The Time column header: the unit the task times are typed in. Switching converts what is already typed
// (withTimeUnit in taskForm.js).
function UnitToggle({ unit, onUnit }) {
  return (
    <div className="flex items-center justify-end gap-2">
      Time
      <span className="inline-flex rounded border border-[#A9B8BF] bg-white p-px" role="group" aria-label="Task times in">
        {[
          ["min", "Minutes"],
          ["s", "Seconds"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-label={label}
            title={label}
            aria-pressed={unit === value}
            onClick={() => onUnit(value)}
            className={`btn h-[22px] min-w-[30px] rounded-[3px] px-1.5 text-[13px] font-medium ${unit === value ? "bg-sel text-teal" : "bg-white text-text-2"}`}
          >
            {value}
          </button>
        ))}
      </span>
    </div>
  );
}

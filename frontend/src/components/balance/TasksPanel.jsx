import { MAX_TASKS } from "../../lib/taskForm.js";
import Button from "../ui/Button.jsx";
import { FieldMessages } from "../ui/Field.jsx";
import Segmented from "../ui/Segmented.jsx";
import TaskRow from "./TaskRow.jsx";

const UNITS = [
  { value: "min", text: "min", label: "Minutes" },
  { value: "s", text: "s", label: "Seconds" },
];

// The tasks as rows of inputs, with Add task under them (docs/design-v2/screens/04-balance).
// The unit switch in the Time column converts what is already typed (withTimeUnit in taskForm.js).
export default function TasksPanel({ tasks, unit, onUnit, errors, cellErrors, focusId, onChange, onAdd, onRemove }) {
  const full = tasks.length >= MAX_TASKS;
  return (
    <section aria-label="Tasks">
      <FieldMessages errors={errors.table} />
      <table className="ui-table ui-table-form">
        <thead>
          <tr>
            <th scope="col" className="w-[48px]">
              <span className="sr-only">Number</span>
            </th>
            <th scope="col" className="w-[146px]">
              Task
            </th>
            <th scope="col" className="w-[184px]">
              <span className="flex items-center gap-[18px]">
                Time
                <Segmented label="Task times in" options={UNITS} value={unit} onChange={onUnit} />
              </span>
            </th>
            <th scope="col">Done after</th>
            <th scope="col" className="w-[40px]">
              <span className="sr-only">Remove</span>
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
      <div className="mt-4 flex flex-wrap items-center gap-[18px]">
        <Button disabled={full} onClick={onAdd}>
          + Add task
        </Button>
        <span className="font-mono text-[13.5px] font-medium text-ink-muted">
          {full ? `${MAX_TASKS} tasks is the maximum.` : "Tab moves between cells. Enter adds a row."}
        </span>
      </div>
    </section>
  );
}

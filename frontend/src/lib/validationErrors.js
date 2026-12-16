// Sorts the 422 details of POST /validate by where they belong on the page.
// Matches on the dot path only, never on the message text (contracts/README.md, "Validation error paths").

const FORM_FIELDS = ["title", "working_time_per_day", "break_time_per_day", "production_per_day"];
const TASK_CELL = /^tasks\.(\d+)\.(name|time|predecessors)(\.\d+)?$/;

// -> { cells: { "2.time": [msg] }, fields: { production_per_day: [msg] }, table: [msg], summary: [{ field, message }] }
export function groupErrors(details, taskCount) {
  const groups = { cells: {}, fields: {}, table: [], summary: [] };
  const add = (map, key, message) => (map[key] ??= []).push(message);

  for (const { field, message } of details) {
    const cell = TASK_CELL.exec(field);
    if (cell && Number(cell[1]) < taskCount) add(groups.cells, `${cell[1]}.${cell[2]}`, message);
    else if (FORM_FIELDS.includes(field)) add(groups.fields, field, message);
    else if (field === "tasks") groups.table.push(message);
    else groups.summary.push({ field, message });
  }
  return groups;
}

const FIELD_LABELS = {
  title: "Title",
  working_time_per_day: "Working time per day",
  break_time_per_day: "Break and down time per day",
  production_per_day: "Production per day",
  tasks: "Tasks",
};

// A readable place for an error path, for the list under the Run button: "Task 3 (C), time".
export function describePath(field, tasks) {
  const cell = TASK_CELL.exec(field);
  if (cell) {
    const i = Number(cell[1]);
    const name = tasks[i]?.name.trim();
    const part = cell[3] ? `predecessor ${Number(cell[3].slice(1)) + 1}` : cell[2];
    return `Task ${i + 1}${name ? ` (${name})` : ""}, ${part}`;
  }
  return FIELD_LABELS[field] ?? (field === "" ? "Request" : field);
}

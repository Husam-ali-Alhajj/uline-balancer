// Sorts the 422 details of POST /validate by where they belong on the page.
// Matches on the dot path only, never on the message text (contracts/README.md, "Validation error paths").

const FORM_FIELDS = [
  "title",
  "working_time_per_day",
  "break_time_per_day",
  "production_per_day",
  "workers",
  "ga_settings.population_size",
  "ga_settings.max_generations",
  "ga_settings.seed",
];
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

// True when some task is longer than the cycle time. That error comes on tasks.{i}.time, and the path is the only
// stable key. The same path also carries field errors (missing, not above 0), but the backend skips the cross-field
// rule when the field itself is invalid: so an error on a time that was sent as a positive number is this one.
export function hasTaskLongerThanCycleTime(details, request) {
  return details.some(({ field }) => {
    const cell = TASK_CELL.exec(field);
    if (!cell || cell[2] !== "time" || cell[3]) return false;
    const time = request?.tasks?.[Number(cell[1])]?.time;
    return Number.isFinite(time) && time > 0;
  });
}

export const CYCLE_TIME_HINT =
  "The cycle time is shorter than the longest task; increase working time or lower production.";

const FIELD_LABELS = {
  title: "Title",
  working_time_per_day: "Working time per day",
  break_time_per_day: "Break and down time per day",
  production_per_day: "Production per day",
  workers: "Workers",
  ga_settings: "Advanced settings",
  "ga_settings.population_size": "Population size",
  "ga_settings.max_generations": "Generations",
  "ga_settings.seed": "Seed",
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
  return FIELD_LABELS[field] ?? FIELD_LABELS[field.split(".")[0]] ?? "Input"; // never a raw path
}

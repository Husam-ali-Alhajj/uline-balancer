// Form state of the Balance page: every input value is kept as typed (a string).
// { title, tasks: [{ id, name, time, predecessors }], working_time_per_day, break_time_per_day, production_per_day,
//   workers, population_size, max_generations, seed }
// The last four are optional: empty means "not sent" (the backend's suggestion or default).
import exampleInput from "../../../contracts/examples/six_task_input.json";

export const MAX_TASKS = 50; // MASTER.md section 4; the backend enforces it too

// Row ids are only React keys; they must stay unique, also after a form is restored from sessionStorage.
let nextRowId = 1;

export function reserveRowIds(form) {
  for (const task of form?.tasks ?? []) nextRowId = Math.max(nextRowId, Number(task.id) + 1 || nextRowId);
}

export const emptyTask = () => ({ id: nextRowId++, name: "", time: "", predecessors: "" });

// Workers and the advanced GA settings, empty. A form saved before these fields existed gets them from here.
export const OPTIONAL_FIELDS = { workers: "", population_size: "", max_generations: "", seed: "" };
const text = (value) => (value === undefined || value === null ? "" : String(value));

export const initialForm = () => ({
  title: "",
  tasks: [emptyTask()],
  working_time_per_day: "480",
  break_time_per_day: "0",
  production_per_day: "",
  ...OPTIONAL_FIELDS,
});

// The six-task example as form state (every value as text, predecessors comma-separated).
export const exampleForm = () => ({
  title: exampleInput.title ?? "",
  tasks: exampleInput.tasks.map((task) => ({
    id: nextRowId++,
    name: task.name,
    time: String(task.time),
    predecessors: (task.predecessors ?? []).join(", "),
  })),
  working_time_per_day: String(exampleInput.working_time_per_day),
  break_time_per_day: String(exampleInput.break_time_per_day ?? 0),
  production_per_day: String(exampleInput.production_per_day),
  ...OPTIONAL_FIELDS,
});

// A request body (what POST /runs was sent) back as form state: Edit input on a failed run.
// Numbers left out of the request (empty in the form) come back empty.
export const formFromRequest = (body) => ({
  title: body?.title ?? "",
  tasks: (body?.tasks ?? []).map((task) => ({
    id: nextRowId++,
    name: task?.name ?? "",
    time: task?.time === undefined || task?.time === null ? "" : String(task.time),
    predecessors: (task?.predecessors ?? []).join(", "),
  })),
  working_time_per_day: body?.working_time_per_day === undefined ? "" : String(body.working_time_per_day),
  break_time_per_day: body?.break_time_per_day === undefined ? "" : String(body.break_time_per_day),
  production_per_day: body?.production_per_day === undefined ? "" : String(body.production_per_day),
  workers: text(body?.workers),
  population_size: text(body?.ga_settings?.population_size),
  max_generations: text(body?.ga_settings?.max_generations),
  seed: text(body?.ga_settings?.seed),
});

export { exampleInput };

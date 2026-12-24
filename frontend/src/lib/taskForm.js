// Form state of the Balance page: every input value is kept as typed (a string).
// { title, tasks: [{ id, name, time, predecessors }], working_time_per_day, break_time_per_day, production_per_day,
//   workers, population_size, max_generations, seed, time_unit }
// time_unit: "min" or "s", the unit of the typed task times. A task also has `minutes`, its exact time, while its
// typed value is a rounded one (after a unit switch or Edit and run again); typing a new time drops it.
// workers, population_size, max_generations and seed are optional: empty means "not sent" (the backend's suggestion or default).
import exampleInput from "../../../contracts/examples/six_task_input.json";
import { inUnit, num } from "./format.js";

export const MAX_TASKS = 50; // MASTER.md section 4; the backend enforces it too

// Row ids are only React keys; they must stay unique, also after a form is restored from sessionStorage.
let nextRowId = 1;

export function reserveRowIds(form) {
  for (const task of form?.tasks ?? []) nextRowId = Math.max(nextRowId, Number(task.id) + 1 || nextRowId);
}

export const emptyTask = () => ({ id: nextRowId++, name: "", time: "", predecessors: "" });

// Workers and the advanced GA settings, empty, and task times in minutes. A form saved before these fields existed gets them from here.
export const OPTIONAL_FIELDS = { workers: "", population_size: "", max_generations: "", seed: "", time_unit: "min" };
const text = (value) => (value === undefined || value === null ? "" : String(value));

// A task's time in minutes for the request: the exact value if there is one, else what was typed ("" when empty).
export function taskMinutes(task, unit) {
  if (Number.isFinite(task.minutes)) return task.minutes;
  const typed = String(task.time ?? "").trim();
  return typed === "" || unit !== "s" ? typed : Number(typed) / 60;
}

// The form with its task times in the other unit. Shown with 2 decimals; the exact minutes are kept, so the line
// stays the same. Empty cells and text that is not a number stay as typed.
export function withTimeUnit(form, unit) {
  if (unit === form.time_unit) return form;
  const tasks = form.tasks.map((task) => {
    const typed = taskMinutes(task, form.time_unit);
    const minutes = Number(typed);
    if (typed === "" || !Number.isFinite(minutes)) return task;
    return { ...task, time: num(inUnit(minutes, unit)), minutes };
  });
  return { ...form, tasks, time_unit: unit };
}

// A request's time as a form cell: written out up to 4 decimals, otherwise rounded to 2 with the exact value kept.
function timeCell(minutes, unit) {
  if (!Number.isFinite(minutes)) return { time: text(minutes) };
  const value = Number(inUnit(minutes, unit).toFixed(8)); // drops the noise of * 60
  const short = Number(value.toFixed(4));
  return { time: short === value ? String(short) : num(value), minutes };
}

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

// A request body (what POST /runs was sent) back as form state, with the task times in the unit they were typed in.
// Numbers left out of the request (empty in the form) come back empty.
export const formFromRequest = (body, unit = "min") => ({
  title: body?.title ?? "",
  tasks: (body?.tasks ?? []).map((task) => ({
    id: nextRowId++,
    name: task?.name ?? "",
    ...timeCell(task?.time, unit),
    predecessors: (task?.predecessors ?? []).join(", "),
  })),
  working_time_per_day: body?.working_time_per_day === undefined ? "" : String(body.working_time_per_day),
  break_time_per_day: body?.break_time_per_day === undefined ? "" : String(body.break_time_per_day),
  production_per_day: body?.production_per_day === undefined ? "" : String(body.production_per_day),
  workers: text(body?.workers),
  population_size: text(body?.ga_settings?.population_size),
  max_generations: text(body?.ga_settings?.max_generations),
  seed: text(body?.ga_settings?.seed),
  time_unit: unit,
});

// The form for a saved run (run.input). The server saves its default GA settings too: those stay empty, as not typed.
const GA_DEFAULTS = { population_size: 50, max_generations: 100 }; // backend/app/schemas/problem.py
export const formFromSavedInput = (input, unit) => {
  const form = formFromRequest(input, unit);
  for (const [key, value] of Object.entries(GA_DEFAULTS)) if (form[key] === String(value)) form[key] = "";
  return form;
};

export { exampleInput };

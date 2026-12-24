// Builds the body of POST /validate and POST /runs (contracts/problem_input.schema.json) from the form state.
// No validation here: the backend checks everything and reports each problem by its field path.

// Form state: every input value is kept as typed (a string); see src/lib/taskForm.js.
// Task times can be typed in seconds (form.time_unit "s"); the request is always in minutes, at full precision.
import { taskMinutes } from "./taskForm.js";

const isBlank = (value) => String(value ?? "").trim() === "";

// Empty number fields are left out, so the backend answers "Field required" for that path.
function setNumber(target, key, value) {
  if (!isBlank(value)) target[key] = Number(value);
}

export function buildRunRequest(form) {
  const request = {
    title: isBlank(form.title) ? null : form.title.trim(),
    tasks: form.tasks.map((task) => {
      const out = {
        name: String(task.name ?? "").trim(),
        predecessors: String(task.predecessors ?? "")
          .split(",")
          .map((name) => name.trim())
          .filter(Boolean),
      };
      setNumber(out, "time", taskMinutes(task, form.time_unit));
      return out;
    }),
  };
  setNumber(request, "working_time_per_day", form.working_time_per_day);
  setNumber(request, "break_time_per_day", form.break_time_per_day);
  setNumber(request, "production_per_day", form.production_per_day);
  // Optional: left out when empty, so the backend uses its suggestion (workers) or its defaults (ga_settings).
  setNumber(request, "workers", form.workers);
  const ga = {};
  setNumber(ga, "population_size", form.population_size);
  setNumber(ga, "max_generations", form.max_generations);
  setNumber(ga, "seed", form.seed);
  if (Object.keys(ga).length) request.ga_settings = ga;
  return request;
}

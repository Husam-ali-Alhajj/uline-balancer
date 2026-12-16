// Builds the body of POST /validate and POST /runs (contracts/problem_input.schema.json) from the form state.
// No validation here: the backend checks everything and reports each problem by its field path.

// Form state: every input value is kept as typed (a string).
// { title, tasks: [{ id, name, time, predecessors }], working_time_per_day, break_time_per_day, production_per_day }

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
      setNumber(out, "time", task.time);
      return out;
    }),
  };
  setNumber(request, "working_time_per_day", form.working_time_per_day);
  setNumber(request, "break_time_per_day", form.break_time_per_day);
  setNumber(request, "production_per_day", form.production_per_day);
  return request;
}

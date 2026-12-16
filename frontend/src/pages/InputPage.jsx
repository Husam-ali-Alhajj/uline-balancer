import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { createRun, getHealth } from "../api/runs.js";
import { buildRunRequest } from "../lib/buildRunRequest.js";
import { describePath, groupErrors } from "../lib/validationErrors.js";
import { useValidation } from "../hooks/useValidation.js";
import exampleInput from "../../../contracts/examples/six_task_input.json";

const MAX_TASKS = 50; // MASTER.md section 4; the backend enforces it too

let nextRowId = 1;
const emptyTask = () => ({ id: nextRowId++, name: "", time: "", predecessors: "" });

const initialForm = () => ({
  title: "",
  tasks: [emptyTask()],
  working_time_per_day: "480",
  break_time_per_day: "0",
  production_per_day: "",
});

// The six-task example as form state (every value as text, predecessors comma-separated).
const exampleForm = () => ({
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
});

export default function InputPage() {
  const navigate = useNavigate();
  const mutation = useMutation({
    mutationFn: createRun,
    onSuccess: ({ run_id }) => navigate(`/runs/${run_id}`),
  });

  // retry: false, so a stopped backend shows as not reachable at once instead of after several retries.
  const health = useQuery({ queryKey: ["health"], queryFn: getHealth, retry: false });

  const [form, setFormState] = useState(initialForm);
  // Errors stay hidden on a fresh page until the first change ("Load example" counts).
  const [touched, setTouched] = useState(false);
  const setForm = (update) => {
    setTouched(true);
    setFormState(update);
    run.reset(); // an old "could not be started" message no longer applies after an edit
  };
  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setTask = (id, key, value) =>
    setForm((f) => ({ ...f, tasks: f.tasks.map((t) => (t.id === id ? { ...t, [key]: value } : t)) }));
  // The cap is checked here too: clicks that arrive before the button re-renders as disabled still stop at 50.
  const addTask = () =>
    setForm((f) => (f.tasks.length >= MAX_TASKS ? f : { ...f, tasks: [...f.tasks, emptyTask()] }));
  const removeTask = (id) => setForm((f) => ({ ...f, tasks: f.tasks.filter((t) => t.id !== id) }));

  const validation = useValidation(form);
  const shownErrors = touched ? validation.errors : [];
  const errors = groupErrors(shownErrors, form.tasks.length);
  const cellErrors = (i, key) => errors.cells[`${i}.${key}`];
  // /validate being down does not block Run: the backend checks the input again on POST /runs.
  const runBlocked = validation.errors.length > 0 || validation.status === "waiting";

  const run = useMutation({
    mutationFn: () => createRun(buildRunRequest(form)),
    onSuccess: ({ run_id }) => navigate(`/runs/${run_id}`),
  });

  return (
    <main className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">New balancing run</h1>
        <BackendStatus health={health} />
      </div>

      <div className="flex gap-3">
        <button className="rounded border border-slate-400 px-4 py-2" onClick={() => setForm(exampleForm())}>
          Load example
        </button>

        {/* FE-F8: the quick demo path - load the example and run in one click */}
        <button
          className="rounded bg-slate-900 px-4 py-2 text-white disabled:opacity-50"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate(exampleInput)}
        >
          {mutation.isPending ? "Starting..." : "Load example and run"}
        </button>
      </div>

      {mutation.isError && (
        <p className="text-red-700">{mutation.error.message}</p>
      )}

      <div className="flex flex-wrap items-start gap-6">
        <section className="grid max-w-3xl flex-1 grid-cols-2 gap-4">
          <Field label="Title (optional)" className="col-span-2" errors={errors.fields.title}>
            <input
              className={inputClass(errors.fields.title)}
              maxLength={100}
              value={form.title}
              onChange={(e) => setField("title", e.target.value)}
            />
          </Field>
          <Field label="Working time per day (min)" errors={errors.fields.working_time_per_day}>
            <NumberInput
              errors={errors.fields.working_time_per_day}
              value={form.working_time_per_day}
              onChange={(v) => setField("working_time_per_day", v)}
            />
          </Field>
          <Field label="Break and down time per day (min)" errors={errors.fields.break_time_per_day}>
            <NumberInput
              errors={errors.fields.break_time_per_day}
              value={form.break_time_per_day}
              onChange={(v) => setField("break_time_per_day", v)}
            />
          </Field>
          <Field label="Production per day (units)" errors={errors.fields.production_per_day}>
            <NumberInput
              errors={errors.fields.production_per_day}
              value={form.production_per_day}
              onChange={(v) => setField("production_per_day", v)}
              step="1"
            />
          </Field>
        </section>

        <InstancePanel validation={validation} />
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Tasks ({form.tasks.length} of {MAX_TASKS})</h2>
        <ErrorList messages={errors.table} />
        <table className="w-full max-w-4xl border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-300 text-left text-slate-600">
              <th className="w-10 py-2">#</th>
              <th className="py-2">Name</th>
              <th className="w-32 py-2">Time (min)</th>
              <th className="py-2">Predecessors (comma-separated names)</th>
              <th className="w-24 py-2" />
            </tr>
          </thead>
          <tbody>
            {form.tasks.map((task, i) => (
              <tr key={task.id} className="border-b border-slate-200 align-top">
                <td className="py-2 text-slate-500">{i + 1}</td>
                <td className="py-1 pr-2">
                  <input
                    className={inputClass(cellErrors(i, "name"))}
                    aria-label={`Task ${i + 1} name`}
                    value={task.name}
                    onChange={(e) => setTask(task.id, "name", e.target.value)}
                  />
                  <ErrorList messages={cellErrors(i, "name")} />
                </td>
                <td className="py-1 pr-2">
                  <NumberInput
                    ariaLabel={`Task ${i + 1} time`}
                    errors={cellErrors(i, "time")}
                    value={task.time}
                    onChange={(v) => setTask(task.id, "time", v)}
                  />
                  <ErrorList messages={cellErrors(i, "time")} />
                </td>
                <td className="py-1 pr-2">
                  <input
                    className={inputClass(cellErrors(i, "predecessors"))}
                    aria-label={`Task ${i + 1} predecessors`}
                    placeholder="e.g. A, B"
                    value={task.predecessors}
                    onChange={(e) => setTask(task.id, "predecessors", e.target.value)}
                  />
                  <ErrorList messages={cellErrors(i, "predecessors")} />
                </td>
                <td className="py-2">
                  <button className="text-red-700 hover:underline" onClick={() => removeTask(task.id)}>
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button
          className="rounded border border-slate-400 px-3 py-1 text-sm disabled:opacity-50"
          disabled={form.tasks.length >= MAX_TASKS}
          onClick={addTask}
        >
          + Add task
        </button>
      </section>

      {errors.summary.length > 0 && (
        <section className="max-w-4xl rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <p className="font-semibold">Other problems with the input</p>
          <ul className="list-disc pl-5">
            {errors.summary.map((e, k) => (
              <li key={k}>
                {describePath(e.field, form.tasks)}: {e.message}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <button
          className="rounded bg-slate-900 px-6 py-2 text-white disabled:opacity-50"
          disabled={runBlocked || run.isPending}
          onClick={() => run.mutate()}
        >
          {run.isPending ? "Starting..." : "Run"}
        </button>
        {run.isError ? (
          <RunError error={run.error} tasks={form.tasks} />
        ) : (
          <RunStatusNote validation={validation} touched={touched} tasks={form.tasks} />
        )}
      </section>

      {/* Temporary (B.1.2): shows the request body that /validate and /runs will receive. */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Request preview</h2>
        <pre className="max-w-4xl overflow-x-auto rounded bg-slate-100 p-3 text-xs" data-testid="request-preview">
          {JSON.stringify(buildRunRequest(form), null, 2)}
        </pre>
      </section>
    </main>
  );
}

// Cycle time and N_min from the last successful check; "–" while invalid or waiting, and for any value that is not
// a finite number (the mock /validate does not validate and can answer null).
function InstancePanel({ validation }) {
  const instance = validation.status === "valid" ? validation.instance : null;
  const cycleTime = instance?.cycle_time;
  const minStations = instance?.min_stations;
  return (
    <aside className="w-56 rounded border border-slate-300 bg-white p-4 text-sm" data-testid="instance-panel">
      <div className="flex justify-between">
        <span className="text-slate-600">Cycle time</span>
        <span className="font-semibold">{Number.isFinite(cycleTime) ? `${cycleTime.toFixed(2)} min` : "–"}</span>
      </div>
      <div className="mt-2 flex justify-between">
        <span className="text-slate-600">Minimum stations</span>
        <span className="font-semibold">{Number.isFinite(minStations) ? minStations : "–"}</span>
      </div>
    </aside>
  );
}

// Always visible under the Run button: why it is disabled, or that the check is unavailable.
function RunStatusNote({ validation, touched, tasks }) {
  if (!touched) return <p className="text-sm text-slate-500">Fill in the form, or load the example, to run.</p>;
  if (validation.status === "unavailable") {
    return <p className="text-sm text-slate-500">Can't check the input right now</p>;
  }
  if (validation.errors.length > 0) {
    const n = validation.errors.length;
    return (
      <div className="text-sm text-red-800" data-testid="run-errors">
        <p className="font-semibold">
          {n} {n === 1 ? "problem" : "problems"} to fix before running:
        </p>
        <ul className="list-disc pl-5">
          {validation.errors.map((e, k) => (
            <li key={k}>
              {describePath(e.field, tasks)}: {e.message}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  if (validation.status === "waiting") return <p className="text-sm text-slate-500">Checking the input...</p>;
  return <p className="text-sm text-green-700">The input is valid.</p>;
}

// POST /runs refused the run (for example 422 validation_error or 429 rate_limited): message and details.
function RunError({ error, tasks }) {
  const details = error?.details ?? [];
  return (
    <div className="text-sm text-red-800" role="alert" data-testid="run-start-error">
      <p className="font-semibold">The run could not be started: {error?.message ?? "Unknown error"}</p>
      {details.length > 0 && (
        <ul className="list-disc pl-5">
          {details.map((d, k) => (
            <li key={k}>
              {describePath(d?.field ?? "", tasks)}: {d?.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const inputClass = (errors) => `input${errors?.length ? " input-error" : ""}`;

function ErrorList({ messages }) {
  if (!messages?.length) return null;
  return (
    <ul className="mt-1 space-y-0.5 text-xs text-red-700">
      {messages.map((m, k) => (
        <li key={k}>{m}</li>
      ))}
    </ul>
  );
}

function Field({ label, className = "", errors, children }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className="text-sm text-slate-700">{label}</span>
      {children}
      <ErrorList messages={errors} />
    </label>
  );
}

function NumberInput({ value, onChange, ariaLabel, errors, step = "any" }) {
  return (
    <input
      className={inputClass(errors)}
      type="number"
      step={step}
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function BackendStatus({ health }) {
  if (health.isPending) return <p className="text-sm text-slate-500">Checking backend...</p>;
  if (health.isError) return <p className="text-sm text-red-700">Backend not reachable</p>;
  return <p className="text-sm text-green-700">Backend connected</p>;
}

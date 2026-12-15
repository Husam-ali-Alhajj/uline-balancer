
import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { createRun } from "../api/runs.js";
import exampleInput from "../../../contracts/examples/six_task_input.json";

const MAX_TASKS = 50;
const EPSILON = 1e-9;

function makeTask(id, name = "", time = "") {
  return { id, name, time, predecessorIds: [] };
}

function findCycleTasks(tasks) {
  const indegree = new Map(
    tasks.map((task) => [task.id, task.predecessorIds.length])
  );
  const successors = new Map(tasks.map((task) => [task.id, []]));

  for (const task of tasks) {
    for (const predecessorId of task.predecessorIds) {
      if (successors.has(predecessorId)) {
        successors.get(predecessorId).push(task.id);
      }
    }
  }

  const ready = tasks
    .filter((task) => indegree.get(task.id) === 0)
    .map((task) => task.id);

  let visited = 0;

  while (ready.length) {
    const current = ready.pop();
    visited += 1;

    for (const nextId of successors.get(current) ?? []) {
      indegree.set(nextId, indegree.get(nextId) - 1);

      if (indegree.get(nextId) === 0) {
        ready.push(nextId);
      }
    }
  }

  if (visited === tasks.length) return [];

  return tasks
    .filter((task) => indegree.get(task.id) > 0)
    .map((task) => task.id);
}

function validateInput(tasks, workingTime, breakTime, production) {
  const errors = {
    tasks: {},
    workingTime: "",
    breakTime: "",
    production: "",
    general: "",
  };

  const working = Number(workingTime);
  const breaks = Number(breakTime);
  const dailyProduction = Number(production);

  // Cycle time = (working time - break time) / production (MASTER.md section 5).
  const breakOk =
    Number.isFinite(breaks) && breaks >= 0 && breaks < working;

  const cycleTime =
    working > 0 && breakOk && dailyProduction > 0
      ? (working - breaks) / dailyProduction
      : null;

  const names = tasks.map((task) => task.name.trim());
  const nameCounts = new Map();

  names.forEach((name) => {
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  });

  if (
    !workingTime ||
    !Number.isFinite(working) ||
    working <= 0
  ) {
    errors.workingTime =
      "Enter working time greater than 0 minutes.";
  }

  if (!Number.isFinite(breaks) || breaks < 0) {
    errors.breakTime =
      "Enter break time of 0 minutes or more.";
  } else if (working > 0 && breaks >= working) {
    errors.breakTime =
      "Break time must be smaller than the working time per day.";
  }

  if (
    !production ||
    !Number.isInteger(dailyProduction) ||
    dailyProduction < 1
  ) {
    errors.production =
      "Enter a whole number of units greater than 0.";
  } else if (cycleTime !== null) {
    // Same rule as the backend: the cycle time cannot be longer than the
    // total work content (contracts/README.md).
    const totalWork = tasks.reduce((sum, task) => {
      const time = Number(task.time);
      return Number.isFinite(time) && time > 0 ? sum + time : sum;
    }, 0);

    if (totalWork > 0 && cycleTime > totalWork + EPSILON) {
      errors.production =
        `The cycle time (${cycleTime.toFixed(2)} min) is longer than the total work (${totalWork.toFixed(2)} min). Increase the production per day.`;
    }
  }

  if (tasks.length < 1) {
    errors.general = "Add at least one task.";
  }

  if (tasks.length > MAX_TASKS) {
    errors.general = `A maximum of ${MAX_TASKS} tasks is allowed.`;
  }

  tasks.forEach((task) => {
    const taskErrors = {};
    const name = task.name.trim();
    const time = Number(task.time);

    if (!name) {
      taskErrors.name = "Enter a task name.";
    } else if (name.length > 40) {
      taskErrors.name =
        "Task names must be 40 characters or fewer.";
    } else if (nameCounts.get(name) > 1) {
      taskErrors.name = "Task names must be unique.";
    }

    if (
      !task.time ||
      !Number.isFinite(time) ||
      time <= 0
    ) {
      taskErrors.time =
        "Enter a task time greater than 0.";
    } else if (
      cycleTime !== null &&
      time > cycleTime + EPSILON
    ) {
      taskErrors.time =
        `This task is longer than the cycle time (${cycleTime.toFixed(2)} min).`;
    }

    const selectedPredecessors = task.predecessorIds
      .map((id) => tasks.find((candidate) => candidate.id === id))
      .filter(Boolean);

    if (
      selectedPredecessors.some(
        (predecessor) => !predecessor.name.trim()
      )
    ) {
      taskErrors.predecessors =
        "Enter a name for each selected predecessor.";
    }

    if (Object.keys(taskErrors).length) {
      errors.tasks[task.id] = taskErrors;
    }
  });

  findCycleTasks(tasks).forEach((id) => {
    errors.tasks[id] = {
      ...errors.tasks[id],
      predecessors:
        "This precedence creates a cycle. Remove one of the links.",
    };
  });

  return {
    errors,
    valid:
      !errors.workingTime &&
      !errors.breakTime &&
      !errors.production &&
      !errors.general &&
      Object.keys(errors.tasks).length === 0,
    cycleTime,
  };
}

function FieldError({ children }) {
  if (!children) return null;

  return (
    <p className="mt-1 text-sm text-red-700">
      {children}
    </p>
  );
}

export default function InputPage() {
  const navigate = useNavigate();

  const [title, setTitle] = useState("");
  const [tasks, setTasks] = useState([makeTask(1, "A", "4")]);
  const [nextTaskId, setNextTaskId] = useState(2);
  const [workingTime, setWorkingTime] = useState("480");
  const [breakTime, setBreakTime] = useState("0");
  const [production, setProduction] = useState("60");
  const [workerOverride, setWorkerOverride] = useState("");

  const mutation = useMutation({
    mutationFn: createRun,
    onSuccess: ({ run_id }) => {
      navigate(`/runs/${run_id}`);
    },
  });

  const validation = useMemo(
    () => validateInput(tasks, workingTime, breakTime, production),
    [tasks, workingTime, breakTime, production]
  );

  const totalWork = tasks.reduce((sum, task) => {
    const value = Number(task.time);

    return Number.isFinite(value) && value > 0
      ? sum + value
      : sum;
  }, 0);

  const minimumStations =
    validation.cycleTime && totalWork > 0
      ? Math.max(
          1,
          Math.ceil(
            totalWork / validation.cycleTime - EPSILON
          )
        )
      : null;

  const suggestedWorkers = minimumStations;

  const workers =
    workerOverride === ""
      ? undefined
      : Number(workerOverride);

  const workerError =
    workerOverride !== "" &&
    (!Number.isInteger(workers) || workers < 1)
      ? "Enter a whole number of workers greater than 0."
      : "";

  function updateTask(taskId, changes) {
    setTasks((current) =>
      current.map((task) =>
        task.id === taskId
          ? { ...task, ...changes }
          : task
      )
    );
  }

  function addTask() {
    if (tasks.length >= MAX_TASKS) return;

    setTasks((current) => [
      ...current,
      makeTask(nextTaskId),
    ]);

    setNextTaskId((current) => current + 1);
  }

  function removeTask(taskId) {
    setTasks((current) =>
      current
        .filter((task) => task.id !== taskId)
        .map((task) => ({
          ...task,
          predecessorIds: task.predecessorIds.filter(
            (id) => id !== taskId
          ),
        }))
    );
  }

  function togglePredecessor(task, predecessorId) {
    const selected =
      task.predecessorIds.includes(predecessorId);

    updateTask(task.id, {
      predecessorIds: selected
        ? task.predecessorIds.filter(
            (id) => id !== predecessorId
          )
        : [...task.predecessorIds, predecessorId],
    });
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (
      !validation.valid ||
      workerError ||
      mutation.isPending
    ) {
      return;
    }

    const payload = {
      title: title.trim() || null,

      tasks: tasks.map((task) => ({
        name: task.name.trim(),
        time: Number(task.time),

        predecessors: task.predecessorIds
          .map(
            (id) =>
              tasks.find((candidate) => candidate.id === id)
                ?.name.trim()
          )
          .filter(Boolean),
      })),

      working_time_per_day: Number(workingTime),
      break_time_per_day: Number(breakTime || 0),
      production_per_day: Number(production),
    };

    if (workers !== undefined) {
      payload.workers = workers;
    }

    mutation.mutate(payload);
  }

  function loadExample() {
    const idByName = new Map(
      exampleInput.tasks.map((task, index) => [
        task.name,
        index + 1,
      ])
    );

    setTitle(exampleInput.title || "");

    setTasks(
      exampleInput.tasks.map((task, index) => ({
        ...makeTask(
          index + 1,
          task.name,
          String(task.time)
        ),

        predecessorIds: (task.predecessors || [])
          .map((name) => idByName.get(name))
          .filter((id) => id !== undefined),
      }))
    );

    setNextTaskId(exampleInput.tasks.length + 1);

    setWorkingTime(
      String(exampleInput.working_time_per_day)
    );

    setBreakTime(
      String(exampleInput.break_time_per_day ?? 0)
    );

    setProduction(
      String(exampleInput.production_per_day)
    );

    setWorkerOverride(
      exampleInput.workers == null
        ? ""
        : String(exampleInput.workers)
    );

    mutation.reset();
  }

  const inputClass =
    "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100";

  // Shown while typing, not only after a submit (the submit button is
  // disabled while the input is invalid, so the user must see why).
  const visibleErrors = validation.errors;

  return (
    <main className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            New balancing run
          </h1>

          <p className="mt-1 text-slate-600">
            Enter each task, its duration and the tasks
            that must be completed before it.
          </p>
        </div>

        <button
          type="button"
          className="rounded-md border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
          onClick={loadExample}
        >
          Load example
        </button>
      </div>

      <form
        className="space-y-6"
        onSubmit={handleSubmit}
        noValidate
      >
        <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">
            Run information
          </h2>

          <label className="block text-sm font-medium text-slate-700">
            Run title

            <input
              className={`${inputClass} mt-1`}
              value={title}
              maxLength={100}
              onChange={(event) =>
                setTitle(event.target.value)
              }
              placeholder="My balancing run"
            />
          </label>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Tasks
              </h2>

              <p className="text-sm text-slate-500">
                Task time is measured in minutes. Maximum 50 tasks.
              </p>
            </div>

            <button
              type="button"
              onClick={addTask}
              disabled={tasks.length >= MAX_TASKS}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              + Add task
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="w-12 px-2 py-3 font-medium">#</th>
                  <th className="w-1/4 px-2 py-3 font-medium">
                    Task name
                  </th>
                  <th className="w-36 px-2 py-3 font-medium">
                    Time (min)
                  </th>
                  <th className="px-2 py-3 font-medium">
                    Predecessors
                  </th>
                  <th className="w-24 px-2 py-3 font-medium">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody>
                {tasks.map((task, index) => {
                  const taskErrors =
                    visibleErrors?.tasks[task.id] ?? {};

                  return (
                    <tr
                      key={task.id}
                      className="border-b border-slate-100 align-top last:border-0"
                    >
                      <td className="px-2 py-3 text-slate-500">
                        {index + 1}
                      </td>

                      <td className="px-2 py-3">
                        <input
                          aria-label={`Task ${index + 1} name`}
                          className={inputClass}
                          maxLength={40}
                          placeholder="e.g. Assemble frame"
                          value={task.name}
                          onChange={(event) =>
                            updateTask(task.id, {
                              name: event.target.value,
                            })
                          }
                        />

                        <FieldError>
                          {taskErrors.name}
                        </FieldError>
                      </td>

                      <td className="px-2 py-3">
                        <input
                          aria-label={`Task ${index + 1} time in minutes`}
                          className={inputClass}
                          type="number"
                          min="0"
                          step="any"
                          placeholder="e.g. 4"
                          value={task.time}
                          onChange={(event) =>
                            updateTask(task.id, {
                              time: event.target.value,
                            })
                          }
                        />

                        <FieldError>
                          {taskErrors.time}
                        </FieldError>
                      </td>

                      <td className="px-2 py-3">
                        <details className="group rounded-md border border-slate-300 px-3 py-2">
                          <summary className="cursor-pointer select-none text-slate-700">
                            {task.predecessorIds.length
                              ? `${task.predecessorIds.length} selected`
                              : "None"}
                          </summary>

                          <div className="mt-2 max-h-44 space-y-2 overflow-y-auto border-t border-slate-100 pt-2">
                            {tasks.filter(
                              (candidate) =>
                                candidate.id !== task.id
                            ).length === 0 ? (
                              <p className="text-xs text-slate-500">
                                Add another task first.
                              </p>
                            ) : (
                              tasks
                                .filter(
                                  (candidate) =>
                                    candidate.id !== task.id
                                )
                                .map((candidate) => (
                                  <label
                                    key={candidate.id}
                                    className="flex items-center gap-2 text-sm text-slate-700"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={task.predecessorIds.includes(
                                        candidate.id
                                      )}
                                      onChange={() =>
                                        togglePredecessor(
                                          task,
                                          candidate.id
                                        )
                                      }
                                      className="h-4 w-4 rounded border-slate-300"
                                    />

                                    <span>
                                      {candidate.name.trim() ||
                                        `Task ${tasks.findIndex(
                                          (item) =>
                                            item.id === candidate.id
                                        ) + 1}`}
                                    </span>
                                  </label>
                                ))
                            )}
                          </div>
                        </details>

                        <FieldError>
                          {taskErrors.predecessors}
                        </FieldError>
                      </td>

                      <td className="px-2 py-3">
                        <button
                          type="button"
                          onClick={() => removeTask(task.id)}
                          disabled={tasks.length === 1}
                          className="rounded-md px-2 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                          aria-label={`Remove task ${index + 1}`}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <FieldError>
            {visibleErrors?.general}
          </FieldError>
        </section>

        <section className="grid gap-5 rounded-lg border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2">
          <div>
            <h2 className="mb-4 text-lg font-semibold text-slate-900">
              Production settings
            </h2>

            <div className="space-y-4">
              <label className="block text-sm font-medium text-slate-700">
                Working time per day (minutes)

                <input
                  className={`${inputClass} mt-1`}
                  type="number"
                  min="0"
                  step="any"
                  value={workingTime}
                  onChange={(event) =>
                    setWorkingTime(event.target.value)
                  }
                />

                <FieldError>
                  {visibleErrors?.workingTime}
                </FieldError>
              </label>

              <label className="block text-sm font-medium text-slate-700">
                Break and down time per day (minutes)

                <input
                  className={`${inputClass} mt-1`}
                  type="number"
                  min="0"
                  step="any"
                  value={breakTime}
                  onChange={(event) =>
                    setBreakTime(event.target.value)
                  }
                />

                <FieldError>
                  {visibleErrors?.breakTime}
                </FieldError>
              </label>

              <label className="block text-sm font-medium text-slate-700">
                Production per day (units)

                <input
                  className={`${inputClass} mt-1`}
                  type="number"
                  min="1"
                  step="1"
                  value={production}
                  onChange={(event) =>
                    setProduction(event.target.value)
                  }
                />

                <FieldError>
                  {visibleErrors?.production}
                </FieldError>
              </label>

              <label className="block text-sm font-medium text-slate-700">
                Worker count override (optional)

                <input
                  className={`${inputClass} mt-1`}
                  type="number"
                  min="1"
                  step="1"
                  placeholder={
                    suggestedWorkers
                      ? `Suggested: ${suggestedWorkers}`
                      : "Leave blank for suggested"
                  }
                  value={workerOverride}
                  onChange={(event) =>
                    setWorkerOverride(event.target.value)
                  }
                />

                <FieldError>{workerError}</FieldError>

                <span className="mt-1 block text-xs font-normal text-slate-500">
                  Leave blank to use the suggested worker count.
                </span>
              </label>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 p-4">
            <h2 className="mb-3 text-lg font-semibold text-slate-900">
              Live calculation
            </h2>

            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:grid-cols-1 lg:grid-cols-3">
              <div className="rounded-md bg-white p-3">
                <dt className="text-xs font-medium text-slate-500">
                  Cycle time
                </dt>

                <dd className="mt-1 text-xl font-semibold text-slate-900">
                  {validation.cycleTime
                    ? `${validation.cycleTime.toFixed(2)} min`
                    : "—"}
                </dd>
              </div>

              <div className="rounded-md bg-white p-3">
                <dt className="text-xs font-medium text-slate-500">
                  Total work
                </dt>

                <dd className="mt-1 text-xl font-semibold text-slate-900">
                  {totalWork.toFixed(2)} min
                </dd>
              </div>

              <div className="rounded-md bg-white p-3">
                <dt className="text-xs font-medium text-slate-500">
                  Minimum stations
                </dt>

                <dd className="mt-1 text-xl font-semibold text-slate-900">
                  {minimumStations ?? "—"}
                </dd>
              </div>
            </dl>

            <p className="mt-3 text-xs text-slate-500">
              Cycle time = (working minutes − break minutes) per day ÷ units per day.
              Minimum stations = total task time ÷ cycle time,
              rounded up.
            </p>
          </div>
        </section>

        {mutation.isError && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            {mutation.error.message ||
              "The run could not be started. Check your input and try again."}

            {mutation.error.details?.length > 0 && (
              <ul className="mt-2 list-inside list-disc">
                {mutation.error.details.map((detail, index) => (
                  <li key={`${detail.field}-${index}`}>
                    {detail.field}: {detail.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={
              mutation.isPending ||
              !validation.valid ||
              Boolean(workerError)
            }
            className="rounded-md bg-slate-900 px-5 py-3 font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {mutation.isPending
              ? "Starting run…"
              : "Run balancing"}
          </button>

          <span className="text-sm text-slate-500">
            {tasks.length} / {MAX_TASKS} tasks
            {workers !== undefined && !workerError
              ? ` · ${workers} workers selected`
              : ""}
          </span>
        </div>
      </form>
    </main>
  );
}

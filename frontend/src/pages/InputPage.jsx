import { useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import ExcelDropZone from "../components/balance/ExcelDropZone.jsx";
import LineSettingsPanel from "../components/balance/LineSettingsPanel.jsx";
import OrderOfWork from "../components/balance/OrderOfWork.jsx";
import ProblemsList from "../components/balance/ProblemsList.jsx";
import RunBlock from "../components/balance/RunBlock.jsx";
import ServerSummary from "../components/balance/ServerSummary.jsx";
import TasksPanel from "../components/balance/TasksPanel.jsx";
import Button from "../components/ui/Button.jsx";
import { FieldMessages } from "../components/ui/Field.jsx";
import { PageTitle } from "../components/ui/Section.jsx";
import { useCountdown } from "../hooks/useCountdown.js";
import { BUSY_PAUSE_S, useStartRun } from "../hooks/useStartRun.js";
import { useValidation } from "../hooks/useValidation.js";
import { buildRunRequest } from "../lib/buildRunRequest.js";
import { MAX_TASKS, emptyTask, exampleForm, exampleInput } from "../lib/taskForm.js";
import { CYCLE_TIME_HINT, groupErrors, hasTaskLongerThanCycleTime } from "../lib/validationErrors.js";
import { useBalanceStore } from "../state/BalanceStore.jsx";

// The Balance page (docs/design-v2/screens/04-balance). The form lives in the BalanceStore, so it is still
// there after a visit to a run; errors stay hidden until the first change ("Load example" counts).
export default function InputPage() {
  const { form, touched, setForm: storeForm, setTimeUnit } = useBalanceStore();
  const { hash } = useLocation(); // "#import": from the Dashboard's "Import from Excel"
  const [focusId, setFocusId] = useState(null); // the row added with Enter or Add task gets the focus
  const [importCount, setImportCount] = useState(0); // each import replaces the form: see useValidation
  const [exampleCount, setExampleCount] = useState(0); // Load example clears the import messages
  // 429 on either start button: count down the Retry-After seconds; both buttons stay off until 0.
  const [waitSeconds, startWait] = useCountdown();
  // 429 too_many_active_runs: Run stays off for a few seconds, without the countdown panel.
  const [busySeconds, startBusy] = useCountdown();
  const onBusy = () => startBusy(BUSY_PAUSE_S);

  // FE-F8: the quick demo path - load the example and run in one click.
  const exampleRun = useStartRun({ onRateLimited: startWait, onBusy });
  const run = useStartRun({ onRateLimited: startWait, onBusy });

  const setForm = (update) => {
    storeForm(update);
    run.reset(); // an old "could not be started" message no longer applies after an edit
  };
  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setTask = (id, key, value) =>
    setForm((f) => ({ ...f, tasks: f.tasks.map((t) => (t.id === id ? { ...t, [key]: value, ...(key === "time" && { minutes: undefined }) } : t)) }));
  // The cap is checked here too: clicks that arrive before the button re-renders as disabled still stop at 50.
  const addTask = () => {
    if (form.tasks.length >= MAX_TASKS) return;
    const task = emptyTask();
    setFocusId(task.id);
    setForm((f) => (f.tasks.length >= MAX_TASKS ? f : { ...f, tasks: [...f.tasks, task] }));
  };
  const removeTask = (id) => setForm((f) => ({ ...f, tasks: f.tasks.filter((t) => t.id !== id) }));
  // Excel import: replaces the task rows, and the line settings when the file has a "Line" sheet. It is a change
  // like typing, so /validate checks the result.
  // The unit toggle follows the sheet's Time column.
  // The imported sheet's name replaces the old title (for example "M1_n50").
  const importTasks = ({ tasks, unit, line, sheet }) => {
    setFocusId(null);
    setImportCount((n) => n + 1);
    setForm((f) => ({
      ...f,
      ...line,
      title: sheet ?? f.title,
      tasks: tasks.map((t) => ({ ...emptyTask(), ...t })),
      time_unit: unit,
    }));
  };
  const loadExample = () => {
    setForm(exampleForm());
    setExampleCount((n) => n + 1);
  };
  const filledTasks = form.tasks.filter((t) => t.name.trim() || String(t.time).trim() || t.predecessors.trim()).length;

  const validation = useValidation(form, importCount);
  // The last N_min from /validate: the workers warning keeps it while each keystroke is checked again.
  const knownMinOperators = useRef(null);
  if (Number.isFinite(validation.instance?.min_stations)) knownMinOperators.current = validation.instance.min_stations;
  const shownErrors = touched ? validation.errors : [];
  const errors = groupErrors(shownErrors, form.tasks.length);
  const cellErrors = (i, key) => errors.cells[`${i}.${key}`];
  const cycleTimeHint = hasTaskLongerThanCycleTime(shownErrors, buildRunRequest(form)) ? CYCLE_TIME_HINT : null;
  // /validate being down does not block Run: the backend checks the input again on POST /runs.
  const runBlocked = validation.errors.length > 0 || validation.status === "waiting";

  return (
    <main>
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <PageTitle sub="Enter the tasks and the line settings.">Balance a line</PageTitle>
        </div>
        <div className="flex gap-3">
          <Button onClick={loadExample}>Load example</Button>
          <Button disabled={exampleRun.isPending || waitSeconds > 0} onClick={() => exampleRun.mutate({ body: exampleInput })}>
            {exampleRun.isPending ? "Starting..." : "Load example and run"}
          </Button>
        </div>
      </div>
      {exampleRun.isError && exampleRun.error?.code !== "rate_limited" && (
        <div role="alert">
          <FieldMessages errors={[exampleRun.error.message]} />
        </div>
      )}

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)_350px] items-start gap-x-11">
        <div className="min-w-0">
          <ExcelDropZone key={exampleCount} taskCount={filledTasks} onImport={importTasks} highlight={hash === "#import"} />
          <TasksPanel
            tasks={form.tasks}
            unit={form.time_unit}
            onUnit={setTimeUnit}
            errors={errors}
            cellErrors={cellErrors}
            focusId={focusId}
            onChange={setTask}
            onAdd={addTask}
            onRemove={removeTask}
          />
          <OrderOfWork form={form} />
        </div>
        <aside className="flex flex-col gap-5">
          <LineSettingsPanel
            form={form}
            errors={errors}
            cycleTimeHint={cycleTimeHint}
            minOperators={validation.instance?.min_stations}
            knownMinOperators={knownMinOperators.current}
            onField={setField}
          />
          <ServerSummary validation={validation} unit={form.time_unit} taskCount={form.tasks.length}>
            <ProblemsList errors={shownErrors} tasks={form.tasks} />
            <RunBlock
              validation={validation}
              touched={touched}
              blocked={runBlocked}
              run={run}
              onRun={() => run.mutate({ body: buildRunRequest(form), unit: form.time_unit })}
              tasks={form.tasks}
              waitSeconds={waitSeconds}
              busy={busySeconds > 0}
              unit={form.time_unit}
            />
          </ServerSummary>
        </aside>
      </div>
    </main>
  );
}

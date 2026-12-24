import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useRun } from "../hooks/useRun.js";
import LineScene from "../components/line/LineScene.jsx";
import ConvergenceChart from "../components/run/ConvergenceChart.jsx";
import OperatorLoadChart from "../components/OperatorLoadChart.jsx";
import OperatorsTable from "../components/run/OperatorsTable.jsx";
import ResultReceipt, { ResultRows } from "../components/run/ResultReceipt.jsx";
import ResultRecommendations from "../components/run/ResultRecommendations.jsx";
import RunFailed from "../components/run/RunFailed.jsx";
import RunProgress from "../components/run/RunProgress.jsx";
import DeleteRunButton from "../components/run/DeleteRunButton.jsx";
import { formatDuration, resolveUnit, runTitle, shortId } from "../lib/format.js";
import { GENERIC_ERROR, isMissingRun } from "../lib/messages.js";
import { toRunModel } from "../lib/runModel.js";
import { baselineLine, workersResultWarning } from "../lib/workers.js";
import Button from "../components/ui/Button.jsx";
import Message from "../components/ui/Message.jsx";
import { PageTitle } from "../components/ui/Section.jsx";
import { Loading } from "../components/ui/States.jsx";
import Tag from "../components/ui/Tag.jsx";
import { taskRelations, toggle } from "../lib/selection.js";
import { isWide } from "../lib/lineScene.js";
import { formFromRequest } from "../lib/taskForm.js";
import { useBalanceStore } from "../state/BalanceStore.jsx";

// Fields: contracts/run_status.schema.json. A succeeded run is read only through toRunModel (src/lib/runModel.js).
// Everything else is read with optional chaining, so an unexpected response shows a message instead of a blank page.
export default function RunPage() {
  const { runId } = useParams();
  const { data: run, isPending, isError, error } = useRun(runId);
  const { runUnit } = useBalanceStore();

  if (isPending) return <Page><Loading>Loading the run...</Loading></Page>;

  if (isError && isMissingRun(error)) {
    return (
      <Page>
        <Message tone="error" title="Run not found" className="max-w-2xl">
          It may have been deleted or belong to another account.
        </Message>
      </Page>
    );
  }

  const model = run?.status === "succeeded" ? toRunModel(run) : null;
  const unit = resolveUnit(runUnit(runId), model?.cycleTime); // how this run's times are shown
  return (
    <Page>
      {run && <RunHeader run={run} model={model} unit={unit} />}
      {isError && (
        <Message tone="error" title="Can't load the run" className="max-w-2xl">
          {error?.message ?? GENERIC_ERROR}
          {!isDone(run) ? " Still trying." : ""}
        </Message>
      )}
      {run && <RunBody run={run} model={model} unit={unit} />}
    </Page>
  );
}

const isDone = (run) => run?.status === "succeeded" || run?.status === "failed";

function formatTime(iso) {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

// Title and subtitle; "Edit and run again" only when this tab holds the run's request;
// Delete when signed in.
function RunHeader({ run, model, unit }) {
  const navigate = useNavigate();
  const { runInputs, setForm } = useBalanceStore();
  const body = runInputs[run?.run_id];
  const finished = formatTime(model?.finishedAt);

  const editAndRunAgain = () => {
    setForm(formFromRequest(body, unit));
    navigate("/balance");
  };

  return (
    <div className="flex items-start justify-between gap-8" data-testid="run-header">
      <div className="min-w-0">
        <PageTitle
          sub={
            model ? (
              <>
                <p data-testid="run-subtitle">
                  {model.taskCount} {model.taskCount === 1 ? "task" : "tasks"}, cycle time {formatDuration(model.cycleTime, unit)}
                </p>
                <p className="mt-0.5 text-[17px] leading-6">
                  {finished ? `Completed ${finished}. ` : ""}Run <span className="font-mono text-[15px]">{shortId(model.runId)}</span>.
                  {baselineLine(model) && <span data-testid="baseline-line"> {baselineLine(model)}.</span>}
                </p>
              </>
            ) : (
              <Tag tone={run.status === "failed" ? "red" : "ink"} data-testid="run-status">
                {STATUS_WORDS[run.status] ?? "Unknown"}
              </Tag>
            )
          }
        >
          {model?.title ?? runTitle(run)}
        </PageTitle>
      </div>
      <div className="flex flex-none flex-wrap items-center justify-end gap-3 pt-1">
        {model && body && <Button onClick={editAndRunAgain}>Edit and run again</Button>}
        {/* The report in a new tab, which prints itself. window.open keeps this tab's sessionStorage for the new
            tab, so the report can show the line settings of a run started here. */}
        {model && (
          <Button variant="primary" onClick={() => window.open(`/runs/${run.run_id}/report?print=1`, "_blank")}>
            Export PDF
          </Button>
        )}
        <DeleteRunButton key={run.run_id} runId={run.run_id} />
      </div>
    </div>
  );
}

const STATUS_WORDS = { queued: "Queued", running: "Running", succeeded: "Completed", failed: "Failed" };

function RunBody({ run, model, unit }) {
  const status = run?.status ?? "unknown";
  return (
    <div className="space-y-4">
      {(status === "queued" || status === "running") && <RunProgress run={run} />}

      {status === "failed" && <RunFailed run={run} />}

      {status === "succeeded" && <Result key={run.run_id} run={run} model={model} unit={unit} />}
    </div>
  );
}

function Result({ run, model, unit }) {
  // The one selection state of the page: null, { operator: n } or { task: name } (src/lib/selection.js).
  const [selection, setSelection] = useState(null);
  const onSelect = useCallback((next) => setSelection((current) => toggle(current, next)), []);
  useEffect(() => {
    if (!selection) return undefined;
    const onKey = (e) => e.key === "Escape" && setSelection(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selection]);
  const inputTasks = run?.input?.tasks;
  const relations = useMemo(() => taskRelations(inputTasks), [inputTasks]);
  const loadChart = model && <OperatorLoadChart model={model} unit={unit} selection={selection} onSelect={onSelect} />;
  const recommendations = (
    <ResultRecommendations
      items={model?.recommendations ?? []}
      modelVersion={model?.modelVersion}
      unit={unit}
      selection={selection}
      onSelect={onSelect}
    />
  );
  const convergence = <ConvergenceChart convergence={model?.convergence ?? []} />;
  if (!model) return null;
  const line = { model, unit, selection, onSelect, relations };
  const workersWarning = workersResultWarning(model.metrics.workers, model.numStations);
  return (
    <div className="flex flex-col gap-7">
      {workersWarning && (
        <Message tone="warning" className="w-fit" data-testid="workers-warning">
          {workersWarning}
        </Message>
      )}
      {isWide(model) ? (
        <LineScene
          {...line}
          corner={<div className="w-[350px]"><ResultReceipt model={model} unit={unit} rows={false} /></div>}
          foot={<div className="w-[320px] border-b border-rule [&>div]:px-0"><ResultRows model={model} unit={unit} /></div>}
        />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)_350px] items-start gap-11">
          <LineScene {...line} />
          <ResultReceipt model={model} unit={unit} />
        </div>
      )}
      {/* Above 8 operators the load chart needs the full width. */}
      {model.operators.length <= 8 ? (
        <>
          <div className="grid grid-cols-2 items-start gap-14">
            {loadChart}
            {recommendations}
          </div>
          {convergence}
        </>
      ) : (
        <>
          {loadChart}
          <div className="grid grid-cols-2 items-start gap-14">
            {recommendations}
            {convergence}
          </div>
        </>
      )}
      <OperatorsTable operators={model.operators} unit={unit} selection={selection} onSelect={onSelect} />
    </div>
  );
}

function Page({ children }) {
  return (
    <main className="flex flex-col gap-5">
      <Button variant="quiet" to="/balance" className="self-start">
        ← Balance a line
      </Button>
      {children}
    </main>
  );
}

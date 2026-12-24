import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useRun } from "../hooks/useRun.js";
import MetricCards from "../components/MetricCards.jsx";
import StationTable from "../components/StationTable.jsx";
import UDiagram from "../components/UDiagram.jsx";
import ConvergenceChart from "../components/run/ConvergenceChart.jsx";
import OperatorLoadChart from "../components/OperatorLoadChart.jsx";
import Recommendations from "../components/Recommendations.jsx";
import RunFailed from "../components/run/RunFailed.jsx";
import RunProgress from "../components/run/RunProgress.jsx";
import DeleteRunButton from "../components/run/DeleteRunButton.jsx";
import { formatDuration, resolveUnit, runTitle, shortId } from "../lib/format.js";
import { GENERIC_ERROR, isMissingRun } from "../lib/messages.js";
import { toRunModel } from "../lib/runModel.js";
import { baselineLine, workersResultWarning } from "../lib/workers.js";
import WarningIcon from "../components/balance/WarningIcon.jsx";
import { taskRelations, toggle } from "../lib/selection.js";
import { FULL_MAX_OPERATORS } from "../lib/uLayout.js";
import { formFromRequest } from "../lib/taskForm.js";
import { useBalanceStore } from "../state/BalanceStore.jsx";

// Fields: contracts/run_status.schema.json. A succeeded run is read only through toRunModel (src/lib/runModel.js).
// Everything else is read with optional chaining, so an unexpected response shows a message instead of a blank page.
export default function RunPage() {
  const { runId } = useParams();
  const { data: run, isPending, isError, error } = useRun(runId);
  const { runUnit } = useBalanceStore();

  if (isPending) return <Page><p className="text-text-2">Loading the run...</p></Page>;

  if (isError && isMissingRun(error)) {
    return (
      <Page>
        <ErrorBox title="Run not found">
          Run not found. It may have been deleted or belong to another account.
        </ErrorBox>
      </Page>
    );
  }

  const model = run?.status === "succeeded" ? toRunModel(run) : null;
  const unit = resolveUnit(runUnit(runId), model?.cycleTime); // how this run's times are shown
  return (
    <Page>
      {run && <RunHeader run={run} model={model} unit={unit} />}
      {isError && (
        <ErrorBox title="Can't load the run">
          {error?.message ?? GENERIC_ERROR}
          {!isDone(run) ? " Still trying." : ""}
        </ErrorBox>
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

// Title and subtitle from the Result board; "Edit and run again" only when this tab holds the run's request;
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
    <div className="flex flex-wrap items-end justify-between gap-4" data-testid="run-header">
      <div>
        <h1 className="page-title">{model?.title ?? runTitle(run)}</h1>
        {model ? (
          <p className="mt-1 text-sm text-text-2" data-testid="run-subtitle">
            {finished ? `Completed ${finished}. ` : ""}
            {model.taskCount} tasks, cycle time {formatDuration(model.cycleTime, unit)}.{" "}
            <span className="text-[13.5px]">
              Run <span className="font-mono">{shortId(model.runId)}</span>
            </span>
          </p>
        ) : (
          <p className="mt-1 text-sm text-text-2">
            <StatusBadge status={run?.status ?? "unknown"} />
          </p>
        )}
        {baselineLine(model) && (
          <p className="mt-0.5 text-sm text-text-2" data-testid="baseline-line">
            {baselineLine(model)}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {model && body && (
          <button
            className="btn inline-flex h-10 items-center rounded border border-[#BFCBD1] bg-white px-3.5 text-sm font-medium"
            onClick={editAndRunAgain}
          >
            Edit and run again
          </button>
        )}
        {/* The report in a new tab, which prints itself. window.open keeps this tab's sessionStorage for the new
            tab, so the report can show the line settings of a run started here. */}
        {model && (
          <button
            className="btn inline-flex h-10 items-center rounded border border-[#BFCBD1] bg-white px-3.5 text-sm font-medium"
            onClick={() => window.open(`/runs/${run.run_id}/report?print=1`, "_blank")}
          >
            Export PDF
          </button>
        )}
        <DeleteRunButton key={run.run_id} runId={run.run_id} />
      </div>
    </div>
  );
}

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
  // Predecessors and successors only when this tab holds the run's request.
  const { runInputs } = useBalanceStore();
  const requestTasks = runInputs[run?.run_id]?.tasks;
  const relations = useMemo(() => taskRelations(requestTasks), [requestTasks]);
  const diagram = model && (
    <UDiagram operators={model.operators} unit={unit} selection={selection} onSelect={onSelect} relations={relations} />
  );
  const loadChart = model && <OperatorLoadChart model={model} unit={unit} selection={selection} onSelect={onSelect} />;
  const recommendations = (
    <Recommendations
      items={model?.recommendations ?? []}
      modelVersion={model?.modelVersion}
      unit={unit}
      selection={selection}
      onSelect={onSelect}
    />
  );
  const convergence = <ConvergenceChart convergence={model?.convergence ?? []} />;
  return (
    <div className="flex flex-col gap-5">
      {model && (
        <>
          <MetricCards model={model} unit={unit} />
          {workersResultWarning(model.metrics.workers, model.numStations) && (
            <p
              role="status"
              className="-mt-2 flex items-start gap-1.5 rounded border border-warn/40 bg-white px-3 py-2 text-sm text-warn-text"
              data-testid="workers-warning"
            >
              <WarningIcon />
              <span>{workersResultWarning(model.metrics.workers, model.numStations)}</span>
            </p>
          )}
          {/* Up to 8 operators the diagram and the chart sit side by side, with the convergence chart full width below; above 8 the diagram is full width. */}
          {model.operators.length <= FULL_MAX_OPERATORS ? (
            <>
              <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-start gap-5">
                {diagram}
                <div className="flex min-w-0 flex-col gap-5">
                  {loadChart}
                  {recommendations}
                </div>
              </div>
              {convergence}
            </>
          ) : (
            <>
              {diagram}
              {loadChart}
              <div className="grid grid-cols-2 items-start gap-5">
                {recommendations}
                {convergence}
              </div>
            </>
          )}
          <StationTable operators={model.operators} unit={unit} selection={selection} onSelect={onSelect} />
        </>
      )}
    </div>
  );
}

const STATUS_WORDS = { queued: "Queued", running: "Running", succeeded: "Completed", failed: "Failed" };
const BADGE = {
  queued: "bg-slate-200 text-slate-800",
  running: "bg-blue-100 text-blue-800",
  succeeded: "bg-green-100 text-green-800",
  failed: "bg-red-100 text-red-800",
};

function StatusBadge({ status }) {
  return (
    <span className={`rounded px-2 py-0.5 text-sm font-semibold ${BADGE[status] ?? "bg-slate-200"}`} data-testid="run-status">
      {STATUS_WORDS[status] ?? "Unknown"}
    </span>
  );
}

function ErrorBox({ title, children }) {
  return (
    <div className="max-w-2xl rounded border border-red-300 bg-red-50 p-4 text-red-800" role="alert">
      <p className="font-semibold">{title}</p>
      <p className="text-sm">{children}</p>
    </div>
  );
}

function Page({ children }) {
  return (
    <main className="flex flex-col gap-5">
      <Link to="/balance" className="text-[14px] text-text-2 hover:underline">
        ← Balance a line
      </Link>
      {children}
    </main>
  );
}

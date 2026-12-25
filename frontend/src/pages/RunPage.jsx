import { useEffect, useMemo, useRef } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useAdviceRun } from "../hooks/useAdviceRun.js";
import { useBuild } from "../hooks/useBuild.js";
import { useFinish } from "../hooks/useFinish.js";
import { useRun } from "../hooks/useRun.js";
import { useRunInput } from "../hooks/useRunInput.js";
import { useSelection } from "../hooks/useSelection.js";
import ComparedWithOriginal from "../components/run/ComparedWithOriginal.jsx";
import LineScene from "../components/line/LineScene.jsx";
import ConvergenceChart from "../components/run/ConvergenceChart.jsx";
import LoadChart, { LOAD_COLUMNS_FROM } from "../components/run/LoadChart.jsx";
import ResultReceipt, { ResultRows } from "../components/run/ResultReceipt.jsx";
import ResultRecommendations from "../components/run/ResultRecommendations.jsx";
import RunFailed from "../components/run/RunFailed.jsx";
import RunProgress from "../components/run/RunProgress.jsx";
import TasksTable from "../components/run/TasksTable.jsx";
import DeleteRunButton from "../components/run/DeleteRunButton.jsx";
import { readOrigin } from "../lib/recommendationRun.js";
import { formatDuration, resolveUnit, runTitle, shortId } from "../lib/format.js";
import { GENERIC_ERROR, isMissingRun } from "../lib/messages.js";
import { toRunModel } from "../lib/runModel.js";
import { baselineLine, workersResultWarning } from "../lib/workers.js";
import Button from "../components/ui/Button.jsx";
import Message from "../components/ui/Message.jsx";
import { PageTitle } from "../components/ui/Section.jsx";
import { Loading } from "../components/ui/States.jsx";
import Tag from "../components/ui/Tag.jsx";
import { revealSelection } from "../lib/reveal.js";
import { keptBy, taskRelations } from "../lib/selection.js";
import { isWide, sceneMode } from "../lib/lineScene.js";
import { useBalanceStore } from "../state/BalanceStore.jsx";

// Fields: contracts/run_status.schema.json. A succeeded run is read only through toRunModel (src/lib/runModel.js).
// Everything else is read with optional chaining, so an unexpected response shows a message instead of a blank page.
export default function RunPage() {
  const { runId } = useParams();
  const { data: run, isPending, isError, error } = useRun(runId);
  const { runUnit } = useBalanceStore();
  const model = useMemo(() => (run?.status === "succeeded" ? toRunModel(run) : null), [run]);
  const inProgress = run?.status === "queued" || run?.status === "running";
  const finishing = useFinish(runId, inProgress, Boolean(model));

  if (isPending) return <Page><Loading>Loading the run...</Loading></Page>;

  if (isError && isMissingRun(error)) {
    return (
      <Page back={false}>
        <Message
          tone="error"
          title="Run not found"
          className="max-w-2xl"
          data-testid="run-not-found"
          actions={<Button variant="primary" to="/balance">Balance a line</Button>}
        >
          It may have been deleted, or it belongs to another account.
        </Message>
      </Page>
    );
  }

  const unit = resolveUnit(runUnit(runId), model?.cycleTime); // how this run's times are shown
  return (
    <Page back={!run}>
      {isError && (
        <Message tone="error" title="Can't load the run" className="max-w-2xl" data-testid="run-load-error">
          {error?.code === "network_error" ? "The balancing engine can't be reached. Check your connection." : (error?.message ?? GENERIC_ERROR)}
          {!isDone(run) ? " This page keeps trying." : ""}
        </Message>
      )}
      {run && <RunBody run={run} model={model} unit={unit} waiting={inProgress || finishing} />}
    </Page>
  );
}

const isDone = (run) => run?.status === "succeeded" || run?.status === "failed";

function formatTime(iso) {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

// The title of a run without a result: its state, and Delete when signed in. (A run in progress has its own: RunProgress.)
function StateTitle({ run }) {
  return (
    <div className="flex items-start justify-between gap-8">
      <div className="min-w-0">
        <PageTitle
          sub={
            <Tag tone={run.status === "failed" ? "red" : "ink"} data-testid="run-status">
              {STATUS_WORDS[run.status] ?? "Unknown"}
            </Tag>
          }
        >
          {runTitle(run)}
        </PageTitle>
      </div>
      <div className="flex-none pt-1">
        <DeleteRunButton key={run.run_id} runId={run.run_id} />
      </div>
    </div>
  );
}

function ResultTitle({ model, unit }) {
  const finished = formatTime(model.finishedAt);
  const workersWarning = workersResultWarning(model.metrics.workers, model.numStations);
  return (
    <div data-testid="run-header">
      <PageTitle
        sub={
          <>
            <p data-testid="run-subtitle">
              {model.taskCount} {model.taskCount === 1 ? "task" : "tasks"}, cycle time {formatDuration(model.cycleTime, unit)}
            </p>
            <p className="mt-0.5 text-[17px] leading-6">
              {finished ? `Completed ${finished}. ` : ""}Run <span className="font-mono text-[15px]">{shortId(model.runId)}</span>.
              {baselineLine(model) && <span data-testid="baseline-line"> {baselineLine(model)}.</span>}
            </p>
          </>
        }
      >
        {model.title}
      </PageTitle>
      {workersWarning && (
        <Message tone="warning" className="mt-4 w-fit" data-testid="workers-warning">
          {workersWarning}
        </Message>
      )}
    </div>
  );
}

// Under the receipt: Edit fills the form with this run's input, Export PDF opens the report; Delete when signed in.
function ResultActions({ run }) {
  const { edit } = useRunInput(run);
  return (
    <div className="mt-5 grid grid-cols-2 gap-3" data-testid="run-actions">
      {edit && <Button aria-label="Edit and run again" title="Edit and run again" onClick={edit}>Edit</Button>}
      {/* The report in a new tab, which prints itself. window.open keeps this tab's sessionStorage for the new
          tab, so the report can show the line settings of a run started here. */}
      <Button variant="primary" onClick={() => window.open(`/runs/${run.run_id}/report?print=1`, "_blank")}>
        Export PDF
      </Button>
      <div className="col-span-2 flex empty:hidden [&>button]:flex-1">
        <DeleteRunButton key={run.run_id} runId={run.run_id} />
      </div>
    </div>
  );
}

const STATUS_WORDS = { failed: "Failed" };

// One page from the start of a run to its end: the empty floor of a waiting run stays, and the result is built on it.
function RunBody({ run, model, unit, waiting }) {
  const status = run?.status ?? "unknown";
  const floor = useRef(null); // the empty floor of the running page (lib/glideFloor.js)
  return (
    <div className="space-y-4">
      {waiting && <RunProgress run={run} floor={floor} />}

      {status === "failed" && <RunFailed run={run} title={<StateTitle run={run} />} />}

      {status !== "failed" && !model && !waiting && <StateTitle run={run} />}

      {status === "succeeded" && model && !waiting && (
        <Result key={run.run_id} run={run} model={model} unit={unit} floor={floor} />
      )}
    </div>
  );
}

function Result({ run, model, unit, floor }) {
  const { selection, onSelect } = useSelection(model); // the one selection of the page (src/lib/selection.js)
  const advised = useAdviceRun(run);
  const [params] = useSearchParams();
  const origin = readOrigin(params, run.run_id); // the run and the recommendation this run was started from
  const inputTasks = run?.input?.tasks;
  const relations = useMemo(() => taskRelations(inputTasks), [inputTasks]);
  const kept = useMemo(() => keptBy(selection, model, relations), [selection, model, relations]);

  // A name in the recommendations also scrolls to its operator or task, once the selection is on the page.
  const find = useRef(false);
  const selectAndFind = (next) => {
    find.current = true;
    onSelect(next);
  };
  useEffect(() => {
    if (find.current && kept) revealSelection(kept, selection.task);
    find.current = false;
  }, [kept, selection]);

  const { root, build, building, onDrawn, replay } = useBuild(run.run_id, floor);

  const line = { model, unit, selection, onSelect, relations, kept };
  const scene = { ...line, onDrawn, onReplay: replay, building };
  const small = sceneMode(model) === "small";
  const columns = model.operators.length >= LOAD_COLUMNS_FROM; // the load chart and the tasks take the full width
  const title = <ResultTitle model={model} unit={unit} />;
  const actions = <ResultActions run={run} />;
  const load = <LoadChart key="load" {...line} small={small} />;
  const tasks = <TasksTable key="tasks" {...line} wide={columns} />;
  const advice = (
    <Row
      key="advice"
      items={[
        model.recommendations.length > 0 && <ResultRecommendations key="recommendations" {...line} onSelect={selectAndFind} advice={advised} />,
        model.convergence.length > 0 && <ConvergenceChart key="convergence" convergence={model.convergence} ga={model.ga} runId={model.runId} />,
      ]}
    />
  );
  const details = columns
    ? [<Row key="load" full items={[load]} />, <Row key="tasks" full items={[tasks]} />]
    : [<Row key="details" items={[load, tasks]} />];
  return (
    <div ref={root} className="flex flex-col gap-6">
      {isWide(model) ? (
        <LineScene
          {...scene}
          head={title}
          corner={<div className="w-[350px]"><ResultReceipt model={model} unit={unit} rows={false} build={build} /></div>}
          foot={
            <div className="w-[320px]">
              <div className="border-b border-rule [&>div]:px-0"><ResultRows model={model} unit={unit} /></div>
              {actions}
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)_350px] items-start gap-11">
          <div className="min-w-0">
            {title}
            <div className="mt-1.5"><LineScene {...scene} /></div>
          </div>
          <div>
            <ResultReceipt model={model} unit={unit} build={build} />
            {actions}
          </div>
        </div>
      )}
      {origin && <ComparedWithOriginal origin={origin} run={run} model={model} unit={unit} />}
      {small ? [...details, advice] : [advice, ...details]}
    </div>
  );
}

// A band of the page under a line: two halves, or one part at full width.
function Row({ items, full = false }) {
  const parts = items.filter(Boolean);
  if (!parts.length) return null;
  return <div className={`section-rule grid items-start gap-14 pt-[22px] ${full ? "" : "grid-cols-2"}`}>{parts}</div>;
}

// back: a link to the form, for a run without a result (a result has Edit, and the tabs).
function Page({ back = true, children }) {
  return (
    <main className="flex flex-col gap-5">
      {back && (
        <Button variant="quiet" to="/balance" className="self-start">
          ← Balance a line
        </Button>
      )}
      {children}
    </main>
  );
}

import { Link, useParams } from "react-router-dom";
import { useRun } from "../hooks/useRun.js";
import MetricCards from "../components/MetricCards.jsx";
import StationTable from "../components/StationTable.jsx";
import UDiagram from "../components/UDiagram.jsx";
import ConvergenceChart from "../components/ConvergenceChart.jsx";
import Recommendations from "../components/Recommendations.jsx";

// Fields: contracts/run_status.schema.json. Everything is read with optional chaining, so an unexpected
// response shows a message instead of a blank page.
export default function RunPage() {
  const { runId } = useParams();
  const { data: run, isPending, isError, error } = useRun(runId);

  if (isPending) return <Page><p className="text-slate-600">Loading the run...</p></Page>;

  if (isError && error?.status === 404) {
    return (
      <Page>
        <ErrorBox title="Run not found">
          Run not found. It may have been deleted or belong to another account.
        </ErrorBox>
      </Page>
    );
  }

  return (
    <Page title={run ? run?.title || "Untitled run" : undefined}>
      {run && <RunHeader run={run} />}
      {isError && (
        <ErrorBox title="Can't load the run">
          {error?.message ?? "Unknown error"}
          {!isDone(run) ? " Still trying every 1.5 seconds." : ""}
        </ErrorBox>
      )}
      {run && <RunBody run={run} />}
    </Page>
  );
}

const isDone = (run) => run?.status === "succeeded" || run?.status === "failed";

function RunHeader({ run }) {
  const created = run?.created_at ? new Date(run.created_at) : null;
  const runtime = run?.result?.ga?.runtime_seconds;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600" data-testid="run-header">
      <StatusBadge status={run?.status ?? "unknown"} />
      <span className="font-mono text-xs" data-testid="run-id">{run?.run_id}</span>
      {created && !Number.isNaN(created.getTime()) && (
        <span data-testid="run-created">Created {created.toLocaleString()}</span>
      )}
      {Number.isFinite(runtime) && <span data-testid="run-runtime">Run time {runtime.toFixed(2)} s</span>}
    </div>
  );
}

function RunBody({ run }) {
  const status = run?.status ?? "unknown";
  return (
    <div className="space-y-4">
      {(status === "queued" || status === "running") && <Progress run={run} />}

      {status === "failed" && (
        <ErrorBox title="The run failed">
          {run?.error?.message ?? "No reason was given."}
          {run?.error?.code && <span className="block text-xs text-red-600">Code: {run.error.code}</span>}
        </ErrorBox>
      )}

      {status === "succeeded" && <Result result={run?.result} />}
    </div>
  );
}

function Progress({ run }) {
  const generation = run?.progress?.generation;
  const max = run?.progress?.max_generations;
  if (run?.status === "queued" || !(max > 0)) {
    return <p className="text-slate-600">{run?.status === "queued" ? "Waiting for a free worker..." : "Starting..."}</p>;
  }
  const percent = Math.min(100, Math.round(((generation ?? 0) / max) * 100));
  return (
    <div className="max-w-xl space-y-1">
      <div
        className="h-3 overflow-hidden rounded bg-slate-200"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={generation ?? 0}
      >
        <div className="h-full bg-slate-900 transition-all" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-sm text-slate-600">
        Generation {generation ?? 0} of {max} ({percent}%)
      </p>
    </div>
  );
}

function Result({ result }) {
  // The scaffold result views need these parts; without them only the raw JSON is shown.
  const complete = result?.instance && result?.metrics && result?.solution?.stations;
  return (
    <div className="space-y-6">
      {complete && (
        <>
          <MetricCards instance={result.instance} metrics={result.metrics} solution={result.solution} />
          <StationTable
            stations={result.solution.stations}
            cycleTime={result.instance.cycle_time}
            bottlenecks={result.metrics.bottleneck_stations}
            highIdle={result.metrics.high_idle_stations}
          />
          <UDiagram solution={result.solution} cycleTime={result.instance.cycle_time} />
          <ConvergenceChart convergence={result.ga?.convergence ?? []} />
          <Recommendations items={result.recommendations ?? []} />
        </>
      )}
      {/* The raw result, collapsed, for checking the numbers above. */}
      <details className="rounded border bg-white p-3" data-testid="result-json">
        <summary className="cursor-pointer font-semibold">Result JSON</summary>
        <pre className="mt-2 max-h-[32rem] overflow-auto text-xs">{JSON.stringify(result ?? null, null, 2)}</pre>
      </details>
    </div>
  );
}

const BADGE = {
  queued: "bg-slate-200 text-slate-800",
  running: "bg-blue-100 text-blue-800",
  succeeded: "bg-green-100 text-green-800",
  failed: "bg-red-100 text-red-800",
};

function StatusBadge({ status }) {
  return (
    <span className={`rounded px-2 py-0.5 text-sm font-semibold ${BADGE[status] ?? "bg-slate-200"}`} data-testid="run-status">
      {status}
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

function Page({ title, children }) {
  return (
    <main className="space-y-4">
      <Link to="/" className="text-sm text-slate-600 hover:underline">
        ← Back to the form
      </Link>
      <h1 className="text-2xl font-semibold">{title || "Balancing run"}</h1>
      {children}
    </main>
  );
}

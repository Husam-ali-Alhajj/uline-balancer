import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth.js";
import Card, { SkeletonRows } from "../components/dashboard/Card.jsx";
import DistanceFromMin from "../components/dashboard/DistanceFromMin.jsx";
import EfficiencyChart from "../components/dashboard/EfficiencyChart.jsx";
import KpiStrip from "../components/dashboard/KpiStrip.jsx";
import LatestRunCard from "../components/dashboard/LatestRunCard.jsx";
import OperatorsVsMinChart from "../components/dashboard/OperatorsVsMinChart.jsx";
import RecentRuns from "../components/dashboard/RecentRuns.jsx";
import { useDashboard } from "../hooks/useDashboard.js";
import { useHasHistory } from "../hooks/useRunList.js";

// The Dashboard (docs/design/Main.dc.html): KPIs and charts over the newest 12 succeeded runs (their details read
// through toRunModel), the latest run's operator load, and the 5 most recent runs.
export default function DashboardPage() {
  const { ready } = useAuth();
  const hasHistory = useHasHistory();
  return (
    <main className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.01em]">Dashboard</h1>
          <p className="mt-1 text-sm text-text-2">Your balancing activity and most recent results.</p>
        </div>
        <BalanceButton />
      </div>
      {!ready ? null : hasHistory ? <Activity /> : <GuestPrompt />}
    </main>
  );
}

function Activity() {
  const { list, listQuery, runs, loadingDetails, skipped } = useDashboard();

  if (listQuery.isPending) return <LoadingLayout />;
  if (listQuery.isError) {
    return (
      <Box>
        <p role="alert" className="text-sm text-bad-text">
          Can&apos;t load your runs: {listQuery.error?.message ?? "Unknown error"}
        </p>
        <button
          type="button"
          disabled={listQuery.isFetching}
          onClick={() => listQuery.refetch()}
          className="mt-3 h-[30px] rounded-[5px] border border-[#BFCBD1] bg-white px-3 text-[13px] font-medium disabled:opacity-50"
        >
          Try again
        </button>
      </Box>
    );
  }
  if (!list.length) {
    return (
      <Box>
        <p className="text-sm font-semibold">No runs yet</p>
        <p className="mt-1 text-sm text-text-2">
          Runs you start while signed in are saved and summarised here.{" "}
          <Link to="/balance" className="font-medium text-teal underline">
            Balance a line
          </Link>
        </p>
      </Box>
    );
  }

  // A run's number in the History list, counted from the oldest (#1), for the operators chart.
  const numberOf = (run) => list.length - list.findIndex((r) => r.run_id === run.summary.run_id);
  const modelsById = Object.fromEntries(runs.map((run) => [run.summary.run_id, run.model]));
  const charts = runs.length > 0;

  return (
    <>
      {skipped > 0 && (
        <p role="status" className="rounded border border-border bg-white px-3 py-2 text-sm text-text-2" data-testid="skipped-notice">
          Some runs could not be loaded.
        </p>
      )}
      <KpiStrip runs={runs} listLength={list.length} loading={loadingDetails} />
      {charts ? (
        <>
          <div className="grid grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] items-start gap-5">
            <EfficiencyChart runs={runs} />
            <LatestRunCard run={runs[0]} />
          </div>
          <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-start gap-5">
            <OperatorsVsMinChart runs={runs} numberOf={numberOf} />
            <DistanceFromMin runs={runs} />
          </div>
        </>
      ) : loadingDetails ? (
        <ChartSkeletons />
      ) : (
        <Box>
          <p className="text-sm text-text-2">No completed runs yet, so there is nothing to chart.</p>
        </Box>
      )}
      <RecentRuns list={list} modelsById={modelsById} loadingDetails={loadingDetails} />
    </>
  );
}

function LoadingLayout() {
  return (
    <>
      <section className="rounded-lg border border-border bg-white">
        <SkeletonRows rows={2} className="p-5" />
      </section>
      <ChartSkeletons />
    </>
  );
}

function ChartSkeletons() {
  return (
    <div className="grid grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] items-start gap-5">
      <Card title="Efficiency per run">
        <SkeletonRows rows={6} />
      </Card>
      <Card title="Latest run">
        <SkeletonRows rows={6} />
      </Card>
    </div>
  );
}

function GuestPrompt() {
  const { enabled } = useAuth();
  const location = useLocation();
  return (
    <Box>
      <p className="text-sm font-semibold">Sign in to see your activity</p>
      <p className="mt-1 text-sm text-text-2">
        Guest runs are not saved, so there is nothing to show here.{" "}
        <Link to="/balance" className="font-medium text-teal underline">
          Balance a line
        </Link>
      </p>
      {enabled && (
        <Link
          to="/sign-in"
          state={{ from: location.pathname }}
          className="mt-3 inline-flex h-9 items-center rounded border border-teal bg-teal px-3.5 text-sm font-medium text-white"
        >
          Sign in
        </Link>
      )}
    </Box>
  );
}

function BalanceButton() {
  return (
    <Link
      to="/balance"
      className="inline-flex h-9 items-center gap-2 rounded border border-teal bg-teal px-3.5 text-sm font-medium text-white"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
      </svg>
      Balance a line
    </Link>
  );
}

function Box({ children }) {
  return <section className="rounded-lg border border-border bg-white px-4 py-4">{children}</section>;
}

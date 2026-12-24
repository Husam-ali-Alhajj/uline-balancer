import { Link, useLocation } from "react-router-dom";
import { loadSession } from "../api/auth.js";
import { useAuth } from "../auth/useAuth.js";
import Card, { SkeletonRows } from "../components/dashboard/Card.jsx";
import DistanceFromMin from "../components/dashboard/DistanceFromMin.jsx";
import EfficiencyChart from "../components/dashboard/EfficiencyChart.jsx";
import KpiStrip from "../components/dashboard/KpiStrip.jsx";
import LatestRunCard from "../components/dashboard/LatestRunCard.jsx";
import OperatorsVsMinChart from "../components/dashboard/OperatorsVsMinChart.jsx";
import QuickActions from "../components/dashboard/QuickActions.jsx";
import RecentRuns from "../components/dashboard/RecentRuns.jsx";
import Welcome from "../components/dashboard/Welcome.jsx";
import { useDashboard } from "../hooks/useDashboard.js";
import { useExampleRun } from "../hooks/useExampleRun.js";
import { useHasHistory } from "../hooks/useRunList.js";
import { GENERIC_ERROR } from "../lib/messages.js";

// The Dashboard (docs/design/Main.dc.html): KPIs and charts over the newest 12 succeeded runs (their details read
// through toRunModel), the latest run's operator load, and the 5 most recent runs. Guests see the welcome content.
export default function DashboardPage() {
  const { ready } = useAuth();
  const hasHistory = useHasHistory();
  const example = useExampleRun();
  // Without a stored session the visitor is a guest: no need to wait for the server (it may be waking up).
  if (!hasHistory && (ready || !loadSession())) return <GuestDashboard example={example} />;
  return (
    <main className="flex flex-col gap-5">
      <div>
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.01em]">Dashboard</h1>
        <p className="mt-1 text-sm text-text-2">Your balancing activity and most recent results.</p>
      </div>
      <QuickActions example={example} />
      {ready && <Activity example={example} />}
    </main>
  );
}

function Activity({ example }) {
  const { list, listQuery, runs, loadingDetails, skipped } = useDashboard();

  if (listQuery.isPending) return <LoadingLayout />;
  if (listQuery.isError) {
    return (
      <Box>
        <p role="alert" className="text-sm text-bad-text">
          Can&apos;t load your runs: {listQuery.error?.message ?? GENERIC_ERROR}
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
      <>
        <Box>
          <p className="text-sm font-semibold">No runs yet</p>
          <p className="mt-1 text-sm text-text-2">
            Runs you start while signed in are saved and summarised here.{" "}
            <Link to="/balance" className="font-medium text-teal underline">
              Balance a line
            </Link>
          </p>
        </Box>
        <Welcome example={example} />
      </>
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

function GuestDashboard({ example }) {
  const { enabled } = useAuth();
  const location = useLocation();
  return (
    <main className="flex flex-col gap-5">
      <div>
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.01em]">Balance U-shaped assembly lines</h1>
        <p className="mt-1 text-sm text-text-2">
          A genetic algorithm assigns your tasks to operators on a U-line and shows the result.
        </p>
      </div>
      <QuickActions example={example} />
      <Welcome example={example} />
      {enabled && (
        <p className="text-[13px] text-text-2" data-testid="sign-in-note">
          <Link to="/sign-in" state={{ from: location.pathname }} className="font-medium text-teal underline">
            Sign in
          </Link>{" "}
          to save your runs.
        </p>
      )}
    </main>
  );
}

function Box({ children }) {
  return <section className="rounded-lg border border-border bg-white px-4 py-4">{children}</section>;
}

import { Link, useLocation } from "react-router-dom";
import { loadSession } from "../api/auth.js";
import { useAuth } from "../auth/useAuth.js";
import EfficiencyChart from "../components/dashboard/EfficiencyChart.jsx";
import { LatestDrawing, LatestReceipt, useLatestRun } from "../components/dashboard/LatestRun.jsx";
import { ExampleProblem, QuickButtons } from "../components/dashboard/QuickActions.jsx";
import RecentRuns from "../components/dashboard/RecentRuns.jsx";
import Welcome from "../components/dashboard/Welcome.jsx";
import ListProblem from "../components/ListProblem.jsx";
import Button from "../components/ui/Button.jsx";
import { PageTitle } from "../components/ui/Section.jsx";
import { EmptyState, Loading } from "../components/ui/States.jsx";
import { useExampleRun } from "../hooks/useExampleRun.js";
import { useHasHistory, useRunList } from "../hooks/useRunList.js";
import { savedRunsLabel } from "../lib/dashboard.js";

// The Dashboard (docs/design-v2/screens/07 and 08). Guests: the ways to start and an example result. Signed in: the
// efficiency line and the recent runs from GET /runs, and the latest completed run, the only one whose details are loaded.
export default function DashboardPage() {
  const { ready } = useAuth();
  const hasHistory = useHasHistory();
  const example = useExampleRun();
  // Without a stored session the visitor is a guest: no need to wait for the server (it may be waking up).
  if (!hasHistory && (ready || !loadSession())) return <GuestDashboard example={example} />;
  return <YourLines example={example} />;
}

function YourLines({ example }) {
  const query = useRunList();
  const list = query.data;
  const summary = list?.find((run) => run.status === "succeeded");
  const latest = useLatestRun(summary);
  const count = list?.length ?? 0;

  return (
    <main>
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0">
          <PageTitle
            sub={count > 0 && <span data-testid="saved-runs">{savedRunsLabel(count)} saved {count === 1 ? "run" : "runs"}</span>}
          >
            Your lines
          </PageTitle>
        </div>
        {count > 0 && <QuickButtons example={example} />}
      </div>
      {count > 0 && <ExampleProblem example={example} />}
      <div className="mt-[26px]">
        {list ? (
          count > 0 ? (
            <Activity list={list} summary={summary} latest={latest} />
          ) : (
            <NoRuns example={example} />
          )
        ) : query.isError ? (
          <ListProblem query={query} />
        ) : (
          <Loading>Loading your runs...</Loading>
        )}
      </div>
    </main>
  );
}

function Activity({ list, summary, latest }) {
  if (!summary) {
    return (
      <div className="flex flex-col gap-[30px]">
        <EmptyState title="No completed runs yet" className="max-w-2xl">
          Your latest result and the efficiency of your runs will show here.
        </EmptyState>
        <RecentRuns list={list} />
      </div>
    );
  }
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_350px] items-start gap-11">
        <div className="flex min-w-0 flex-col gap-[30px]">
          <EfficiencyChart list={list} />
          <RecentRuns list={list} />
        </div>
        <LatestReceipt summary={summary} latest={latest} />
      </div>
      <div className="mt-[34px]">
        <LatestDrawing summary={summary} latest={latest} />
      </div>
    </>
  );
}

function NoRuns({ example }) {
  return (
    <>
      <EmptyState title="No runs yet" className="mb-6 max-w-2xl" actions={<Button variant="primary" to="/balance">Balance a line</Button>}>
        Runs you start while signed in are saved and summarised here.
      </EmptyState>
      <Welcome example={example} />
    </>
  );
}

function GuestDashboard({ example }) {
  const { enabled } = useAuth();
  const location = useLocation();
  return (
    <main>
      <PageTitle sub="A genetic algorithm assigns your tasks to operators and shows the result.">
        Balance U-shaped assembly lines
      </PageTitle>
      <div className="mt-6">
        <Welcome example={example} />
      </div>
      {enabled && (
        <p className="mt-6 text-[18px] leading-[26px] text-ink-muted" data-testid="sign-in-note">
          <Link to="/sign-in" state={{ from: location.pathname }} className="text-ink underline decoration-1 underline-offset-4">
            Sign in
          </Link>{" "}
          to save your runs.
        </p>
      )}
    </main>
  );
}

import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth.js";
import RunRow from "../components/history/RunRow.jsx";
import { useHasHistory, useRunList } from "../hooks/useRunList.js";
import ListProblem from "../components/ListProblem.jsx";
import Button from "../components/ui/Button.jsx";
import { DataTable } from "../components/ui/DataTable.jsx";
import Message from "../components/ui/Message.jsx";
import { PageTitle } from "../components/ui/Section.jsx";
import { EmptyState, Loading } from "../components/ui/States.jsx";
import { savedRunsLabel } from "../lib/dashboard.js";

// The History page (docs/design-v2/screens/10-history): the signed-in user's runs from GET /runs, newest first.
// The backend sends at most 50 runs and no total, so the pager is client-side and shows "50+" for a full list.
const PAGE_SIZE = 10;
// The Run column has room to spare: Sprint 8 puts a 36 px column with the Compare tick boxes in front of it.
const HEADERS = [
  { label: "Run", className: "w-[36%]" },
  { label: "Tasks", className: "w-[8%]" },
  { label: "Operators", className: "w-[11%]" },
  { label: "Efficiency", className: "w-[11%]" },
  { label: "When", className: "w-[15%]" },
  { label: "Status", className: "w-[12%]" },
  { label: <span className="sr-only">Actions</span>, className: "w-[7%]" },
];

export default function HistoryPage() {
  const { ready } = useAuth();
  const hasHistory = useHasHistory();
  const location = useLocation();
  const navigate = useNavigate();
  // A one-line notice passed by the page that sent us here ("Run deleted"): kept here, then removed from the
  // history entry so a reload does not show it again.
  const [notice] = useState(location.state?.notice ?? null);
  useEffect(() => {
    if (location.state?.notice) navigate(".", { replace: true, state: null });
  }, [location.state, navigate]);

  const { data: runs } = useRunList(); // the same query as the list below

  return (
    <main>
      <div className="flex items-start justify-between gap-5">
        <div>
          <PageTitle sub="Every run saved to your account. Guest runs are not saved.">History</PageTitle>
        </div>
        {/* An empty list has its own button. */}
        {runs?.length > 0 && <Button variant="primary" to="/balance">Balance a line</Button>}
      </div>
      {notice && (
        <Message className="mt-5 w-fit" data-testid="history-notice">
          {notice}
        </Message>
      )}
      <div className="mt-[26px]">{!ready ? null : hasHistory ? <RunList /> : <GuestPrompt />}</div>
    </main>
  );
}

function RunList() {
  const query = useRunList();
  const { data: runs, isPending, isError } = query;
  const [page, setPage] = useState(0);

  if (isPending) return <Loading>Loading your runs...</Loading>;
  if (isError) return <ListProblem query={query} />;
  if (!runs?.length) {
    return (
      <EmptyState title="No runs yet" className="max-w-2xl" actions={<Button variant="primary" to="/balance">Balance a line</Button>}>
        Runs you start while signed in are saved here.
      </EmptyState>
    );
  }

  // After a delete the list can be shorter: stay on the last page that still has rows.
  const pages = Math.ceil(runs.length / PAGE_SIZE);
  const current = Math.min(page, pages - 1);
  const first = current * PAGE_SIZE;
  const shown = runs.slice(first, first + PAGE_SIZE);

  return (
    <section data-testid="history">
      <DataTable columns={HEADERS}>
        {shown.map((run) => (
          <RunRow key={run.run_id} run={run} />
        ))}
      </DataTable>
      <div className="mt-4 flex items-center justify-between">
        <span className="num font-mono text-[14px] font-medium text-ink-muted" data-testid="pager-range">
          {first + 1} to {first + shown.length} of {savedRunsLabel(runs.length)}
        </span>
        {pages > 1 && (
          <span className="inline-flex gap-3">
            <Button disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button>
            <Button disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</Button>
          </span>
        )}
      </div>
    </section>
  );
}

function GuestPrompt() {
  const { enabled } = useAuth();
  const location = useLocation();
  return (
    <EmptyState
      title="Sign in to see your saved runs"
      className="max-w-2xl"
      actions={
        enabled ? (
          <Button variant="primary" to="/sign-in" state={{ from: location.pathname }}>Sign in</Button>
        ) : (
          <Button variant="primary" to="/balance">Balance a line</Button>
        )
      }
    >
      {enabled ? "Runs started as a guest are not saved." : "Sign-in is not available right now, so runs are not saved."}
    </EmptyState>
  );
}

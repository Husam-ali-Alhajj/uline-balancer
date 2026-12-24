import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth.js";
import RunRow from "../components/history/RunRow.jsx";
import { useHasHistory, useRunList } from "../hooks/useRunList.js";
import ListProblem from "../components/ListProblem.jsx";
import Button from "../components/ui/Button.jsx";
import Message from "../components/ui/Message.jsx";
import { EmptyState, Loading } from "../components/ui/States.jsx";

// The History page (docs/design/History.dc.html): the signed-in user's runs from GET /runs, newest first.
// The backend sends at most 50 runs and no total, so the pager is client-side and shows "50+" for a full list.
const PAGE_SIZE = 10;
const LIST_LIMIT = 50; // the backend's limit (app/services/run_service.py, list_runs)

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

  return (
    <main className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">History</h1>
          <p className="mt-1 text-sm text-text-2">Every run saved to your account. Guest runs are not saved to an account.</p>
        </div>
        <Link
          to="/balance"
          className="btn inline-flex h-10 items-center gap-2 rounded border border-teal bg-teal px-3.5 text-sm font-medium text-white"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Balance a line
        </Link>
      </div>
      {notice && (
        <Message className="w-fit" data-testid="history-notice">
          {notice}
        </Message>
      )}
      {!ready ? null : hasHistory ? <RunList /> : <GuestPrompt />}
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
  const total = runs.length >= LIST_LIMIT ? `${LIST_LIMIT}+` : String(runs.length);

  return (
    <section className="min-w-0 card rounded-lg border border-border bg-white" data-testid="history">
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col" className="w-[29%] text-left">Run</th>
            <th scope="col" className="w-[9%] text-right">Tasks</th>
            <th scope="col" className="w-[11%] text-right">Operators</th>
            <th scope="col" className="w-[12%] text-right">Efficiency</th>
            <th scope="col" className="w-[16%] text-left">Date</th>
            <th scope="col" className="w-[14%] text-left">Status</th>
            <th scope="col" className="w-[9%] text-right">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((run) => (
            <RunRow key={run.run_id} run={run} />
          ))}
        </tbody>
      </table>
      <div className="flex items-center justify-between border-t border-border px-5 py-2.5 text-[14px] text-text-2">
        <span className="font-mono" data-testid="pager-range">
          {first + 1} to {first + shown.length} of {total}
        </span>
        <span className="inline-flex gap-2">
          <PagerButton disabled={current === 0} onClick={() => setPage(current - 1)}>
            Previous
          </PagerButton>
          <PagerButton disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
            Next
          </PagerButton>
        </span>
      </div>
    </section>
  );
}

function PagerButton({ disabled, onClick, children }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="btn h-[34px] rounded-[5px] border border-[#BFCBD1] bg-white px-3 text-[14px] font-medium text-text disabled:border-[#CBD5DA] disabled:text-[#8A99A2]"
    >
      {children}
    </button>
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

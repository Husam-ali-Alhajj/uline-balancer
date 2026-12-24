import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth.js";
import RunRow from "../components/history/RunRow.jsx";
import { useHasHistory, useRunList } from "../hooks/useRunList.js";
import { GENERIC_ERROR } from "../lib/messages.js";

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
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.01em]">History</h1>
          <p className="mt-1 text-sm text-text-2">Every run saved to your account. Guest runs are not saved to an account.</p>
        </div>
        <Link
          to="/balance"
          className="inline-flex h-9 items-center gap-2 rounded border border-teal bg-teal px-3.5 text-sm font-medium text-white"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Balance a line
        </Link>
      </div>
      {notice && (
        <p role="status" className="rounded border border-border bg-white px-3 py-2 text-sm" data-testid="history-notice">
          {notice}
        </p>
      )}
      {!ready ? null : hasHistory ? <RunList /> : <GuestPrompt />}
    </main>
  );
}

function RunList() {
  const { data: runs, isPending, isError, error, refetch, isFetching } = useRunList();
  const [page, setPage] = useState(0);

  if (isPending) return <Box><p className="text-sm text-text-2">Loading your runs...</p></Box>;
  if (isError) {
    return (
      <Box>
        <p role="alert" className="text-sm text-bad-text">
          Can&apos;t load your runs: {error?.message ?? GENERIC_ERROR}
        </p>
        <button
          type="button"
          disabled={isFetching}
          onClick={() => refetch()}
          className="mt-3 h-[30px] rounded-[5px] border border-[#BFCBD1] bg-white px-3 text-[13px] font-medium disabled:opacity-50"
        >
          Try again
        </button>
      </Box>
    );
  }
  if (!runs?.length) {
    return (
      <Box>
        <p className="text-sm font-semibold">No runs yet</p>
        <p className="mt-1 text-sm text-text-2">
          Runs you start while signed in are saved here.{" "}
          <Link to="/balance" className="font-medium text-teal underline">
            Balance a line
          </Link>
        </p>
      </Box>
    );
  }

  // After a delete the list can be shorter: stay on the last page that still has rows.
  const pages = Math.ceil(runs.length / PAGE_SIZE);
  const current = Math.min(page, pages - 1);
  const first = current * PAGE_SIZE;
  const shown = runs.slice(first, first + PAGE_SIZE);
  const total = runs.length >= LIST_LIMIT ? `${LIST_LIMIT}+` : String(runs.length);

  return (
    <section className="min-w-0 rounded-lg border border-border bg-white" data-testid="history">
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
      <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-[13px] text-text-2">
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
      className="h-[30px] rounded-[5px] border border-[#BFCBD1] bg-white px-3 text-[13px] font-medium text-text disabled:border-[#CBD5DA] disabled:text-[#8A99A2]"
    >
      {children}
    </button>
  );
}

function GuestPrompt() {
  const { enabled } = useAuth();
  const location = useLocation();
  return (
    <Box>
      <p className="text-sm font-semibold">Sign in to see your saved runs</p>
      <p className="mt-1 text-sm text-text-2">
        {enabled ? "Runs started as a guest are not saved." : "Sign-in is not available right now, so runs are not saved."}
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

function Box({ children }) {
  return <section className="rounded-lg border border-border bg-white px-4 py-4">{children}</section>;
}

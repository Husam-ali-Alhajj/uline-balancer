import { Link } from "react-router-dom";
import ExampleRunStatus from "./ExampleRunStatus.jsx";

// The three ways to start, in one row at the top of the Dashboard. example: useExampleRun().
const card =
  "flex min-w-0 items-start gap-3 card card-link rounded-lg border border-border bg-white px-5 py-5 text-left hover:border-teal disabled:opacity-60 disabled:hover:border-border";

export default function QuickActions({ example }) {
  return (
    <div className="flex flex-col gap-3" data-testid="quick-actions">
      <div className="grid grid-cols-3 gap-5">
        <button type="button" className={card} disabled={example.disabled} onClick={() => example.start("actions")}>
          <Body icon="M7 5l11 7-11 7z" title={example.pending ? "Starting..." : "Try the example"}>
            Run a six-task line and see the result.
          </Body>
        </button>
        <Link to="/balance" className={card}>
          <Body icon="M6 4v9a6 6 0 0 0 12 0V4" title="Balance a line">
            Enter your own tasks and line settings.
          </Body>
        </Link>
        <Link to="/balance#import" className={card}>
          <Body icon="M12 16V4M7 9l5-5 5 5M4 20h16" title="Import from Excel">
            Load the tasks from an .xlsx file.
          </Body>
        </Link>
      </div>
      <ExampleRunStatus example={example} source="actions" />
    </div>
  );
}

function Body({ icon, title, children }) {
  return (
    <>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none text-teal">
        <path d={icon} />
      </svg>
      <span className="min-w-0">
        <span className="block text-[16px] font-semibold leading-6">{title}</span>
        <span className="mt-0.5 block text-[14px] text-text-2">{children}</span>
      </span>
    </>
  );
}

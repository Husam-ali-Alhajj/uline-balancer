import { Link } from "react-router-dom";
import Button from "../ui/Button.jsx";
import ExampleRunStatus from "./ExampleRunStatus.jsx";

// The three ways to start. example: useExampleRun().
const CARD = "card card-link block min-w-0 rounded-box border-[1.5px] border-ink bg-card px-5 py-[18px] text-left disabled:opacity-50";

// As cards, for a visitor without runs (docs/design-v2/screens/07-dashboard-guest).
export default function QuickActions({ example }) {
  return (
    <div data-testid="quick-actions">
      <div className="grid grid-cols-3 gap-[18px]">
        <button type="button" className={CARD} disabled={example.disabled} onClick={() => example.start("actions")}>
          <Body title={example.pending ? "Starting..." : "Try the example"}>Run a six-task line and see the result.</Body>
        </button>
        <Link to="/balance" className={CARD}>
          <Body title="Balance a line">Enter your own tasks and settings.</Body>
        </Link>
        <Link to="/balance#import" className={CARD}>
          <Body title="Import from Excel">Load the tasks from an .xlsx file.</Body>
        </Link>
      </div>
      <ExampleProblem example={example} />
    </div>
  );
}

// As buttons next to the page title, for a user with runs (docs/design-v2/screens/08-dashboard-signed-in).
export function QuickButtons({ example }) {
  return (
    <div className="flex flex-none gap-3" data-testid="quick-actions">
      <Button disabled={example.disabled} onClick={() => example.start("actions")}>
        {example.pending ? "Starting..." : "Try the example"}
      </Button>
      <Button to="/balance#import">Import from Excel</Button>
      <Button variant="primary" to="/balance">Balance a line</Button>
    </div>
  );
}

// Why the example did not start.
export const ExampleProblem = ({ example }) => (
  <div className="mt-4 max-w-xl empty:hidden">
    <ExampleRunStatus example={example} source="actions" />
  </div>
);

const Body = ({ title, children }) => (
  <>
    <span className="block text-[22px] font-semibold leading-[26px]">{title}</span>
    <span className="block text-[17.5px] leading-6 text-ink-muted">{children}</span>
  </>
);

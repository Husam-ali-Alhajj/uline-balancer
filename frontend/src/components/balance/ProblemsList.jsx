import { describePath } from "../../lib/validationErrors.js";
import WarningIcon from "./WarningIcon.jsx";

// Every problem from /validate in one list, with where it is: "Task 3 (C), time: ...".
export default function ProblemsList({ errors, tasks }) {
  if (!errors.length) return null;
  const n = errors.length;
  return (
    <div className="mt-3.5 flex items-start gap-2 border-t border-border pt-3.5" data-testid="run-errors">
      <WarningIcon size={16} />
      <div className="min-w-0">
        <div className="text-[14.5px] font-semibold text-bad-text">
          {n} {n === 1 ? "problem" : "problems"} to fix
        </div>
        <ul className="mt-0.5 space-y-0.5 text-[13.5px] leading-[1.45] text-text-2">
          {errors.map((e, k) => (
            <li key={k}>
              {describePath(e.field, tasks)}: {e.message}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

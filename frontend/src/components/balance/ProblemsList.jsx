import { describePath } from "../../lib/validationErrors.js";
import { AlertIcon } from "../ui/Icons.jsx";

// Every problem from /validate in one list, with where it is: "Task 3 (C), time: ...". A long list scrolls, so Run
// stays in reach.
export default function ProblemsList({ errors, tasks }) {
  if (!errors.length) return null;
  const n = errors.length;
  return (
    <div className="mb-4 mt-2 flex items-start gap-2.5" data-testid="run-errors">
      <AlertIcon size={22} />
      <div className="min-w-0">
        <p className="text-[18px] font-semibold leading-[22px]">
          {n} {n === 1 ? "problem" : "problems"} to fix
        </p>
        <ul tabIndex={n > 6 ? 0 : undefined} aria-label="Problems to fix" className="mt-1 max-h-[300px] space-y-1 overflow-y-auto break-words text-[15.5px] leading-5 text-ink-muted">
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

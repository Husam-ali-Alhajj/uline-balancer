import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { validateProblem } from "../../api/runs.js";
import { useRunInput } from "../../hooks/useRunInput.js";
import { formatDuration, runTitle } from "../../lib/format.js";
import EmptyLine from "../line/EmptyLine.jsx";
import { ProgressBar } from "../ui/LoadBar.jsx";
import { Receipt, ReceiptRow } from "../ui/Receipt.jsx";
import { PageTitle } from "../ui/Section.jsx";

// A run that is waiting or in progress (docs/design-v2/screens/05-running), from real server values only:
// progress.generation / progress.max_generations, the time since started_at, the saved input's stop setting, and the
// cycle time and minimum operators from POST /validate with that input. What is not known yet is left out.
// The server first reports progress after about a second; until then the bar is empty.
// floor: a ref that gets the empty floor (EmptyLine). A run that has just succeeded is shown for a moment with a full bar
// (hooks/useFinish.js) and the number of generations of its result.
export default function RunProgress({ run, floor }) {
  const { unit } = useRunInput(run);
  const { data } = useQuery({
    queryKey: ["run-instance", run.run_id],
    queryFn: () => validateProblem(run.input),
    enabled: Boolean(run.input),
    staleTime: Infinity,
    retry: false,
  });
  const minimum = data?.instance?.min_stations;
  const cycleTime = data?.instance?.cycle_time;
  const tasks = run.input?.tasks?.length;

  const queued = run.status === "queued";
  const done = run.status === "succeeded";
  const max = run.progress?.max_generations ?? (done ? run.input?.ga_settings?.max_generations : undefined);
  const generation = (done ? run.result?.ga?.generations_run : undefined) ?? run.progress?.generation ?? 0;
  const share = done ? 1 : !queued && max > 0 ? Math.min(1, generation / max) : 0;
  const patience = run.input?.ga_settings?.stagnation_limit;

  const startedAt = Date.parse(run.started_at ?? "");
  const hasStart = !queued && Number.isFinite(startedAt);
  const finishedAt = Date.parse(run.finished_at ?? "");
  const clock = useNow(hasStart && !done);
  const now = done && Number.isFinite(finishedAt) ? finishedAt : clock;
  const elapsed = Math.max(0, Math.floor((now - startedAt) / 1000)); // max(0, ...): the server clock may be a little ahead

  const facts = [runTitle(run)];
  if (tasks) facts.push(`${tasks} ${tasks === 1 ? "task" : "tasks"}`);
  if (Number.isFinite(cycleTime)) facts.push(`cycle time ${formatDuration(cycleTime, unit)}`);

  return (
    <WaitingLine
      title={<PageTitle sub={facts.join(", ")}>Balancing the line</PageTitle>}
      line={<EmptyLine count={minimum ?? 0} shown={Math.floor(share * (minimum ?? 0))} hurry={done} floor={floor} />}
    >
      <Receipt title={queued ? "Waiting" : done ? "Done" : "In progress"} data-testid="run-progress">
        <div className="px-[18px] pb-[22px] pt-5">
          <p role="status" className="mb-[18px] text-[30px] font-medium leading-9">
            {done ? "Line balanced" : queued ? "Waiting to start" : max > 0 ? "Trying different task orders" : "Starting..."}
          </p>
          <ProgressBar value={done ? 1 : generation} max={queued ? undefined : done ? 1 : max} label="Run progress" />
          <div className="num mt-2.5 flex min-h-5 justify-between font-mono text-[14.5px] font-semibold leading-5">
            <span>{!queued && max > 0 ? `Generation ${generation} of ${max}` : ""}</span>
            {hasStart && <span data-testid="elapsed">{elapsed} s</span>}
          </div>
          {Number.isFinite(patience) && (
            <p className="mt-[18px] text-[18px] leading-[26px] text-ink-muted">
              It stops early when {patience} {patience === 1 ? "generation" : "generations"} in a row{" "}
              {patience === 1 ? "brings" : "bring"} nothing better.
            </p>
          )}
        </div>
        {Number.isFinite(minimum) && <ReceiptRow label="Minimum operators">{minimum}</ReceiptRow>}
      </Receipt>
    </WaitingLine>
  );
}

// A line without a result: the title and the empty floor on the left; the state of the run on the right, where the receipt
// of the result comes. A run that fails keeps this page (RunFailed).
export function WaitingLine({ title, line, children }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_350px] items-start gap-11">
      <div className="min-w-0">
        <div className="min-h-[86px]" data-testid="run-header">{title}</div>
        <div className="mt-2.5">{line}</div>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

// The current time, refreshed a few times a second while active.
function useNow(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now()); // at once, not only after the first tick
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

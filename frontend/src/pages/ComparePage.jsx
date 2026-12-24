import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import LineScene from "../components/line/LineScene.jsx";
import Button from "../components/ui/Button.jsx";
import LoadBar from "../components/ui/LoadBar.jsx";
import MarkerNumber from "../components/ui/MarkerNumber.jsx";
import Message from "../components/ui/Message.jsx";
import { PageTitle } from "../components/ui/Section.jsx";
import { Loading } from "../components/ui/States.jsx";
import { useRunDetail } from "../hooks/useRunDetail.js";
import { useWidth } from "../hooks/useWidth.js";
import { compareRuns } from "../lib/compare.js";
import { formatDuration, listDate, resolveUnit, runTitle, shortId } from "../lib/format.js";
import { buildScene, isWide, sceneMode } from "../lib/lineScene.js";
import { GENERIC_ERROR, isMissingRun } from "../lib/messages.js";
import { toRunModel } from "../lib/runModel.js";
import { useBalanceStore } from "../state/BalanceStore.jsx";

// /compare?a=<run id>&b=<run id> (docs/design-v2/screens/11-compare): two runs side by side, a on the left. What differs is
// shaded, and the right side says by how much. A side without a result says why; the other side is still shown.
const COLUMNS = "grid grid-cols-2 gap-x-14";
const MAX_TASKS = 8; // tasks that differ, in the list

export default function ComparePage() {
  const [params] = useSearchParams();
  const ids = [params.get("a") ?? "", params.get("b") ?? ""];
  const queries = [useRunDetail(ids[0]), useRunDetail(ids[1])];
  const { runUnit } = useBalanceStore();
  const [runA, runB] = queries.map((q) => q.data);
  const sides = useMemo(
    () =>
      [runA, runB].map((run) => {
        const model = run?.status === "succeeded" ? toRunModel(run) : null;
        return model && { run, model, input: run.input };
      }),
    [runA, runB],
  );
  const both = sides.every(Boolean);

  // One unit for both: the one they were typed in when that is the same, otherwise it follows the longer cycle.
  const units = ids.map(runUnit);
  const unit = resolveUnit(units[0] === units[1] ? units[0] : "auto", Math.max(...sides.map((side) => side?.model.cycleTime ?? 0)));
  const rows = useMemo(() => compareRuns(sides, unit), [sides, unit]);

  return (
    <main data-testid="compare">
      <PageTitle sub={both ? <span data-testid="compare-summary">{summary(sides, rows, unit, ids)}</span> : "Two runs side by side."}>Compare two runs</PageTitle>

      <div className={`${COLUMNS} mt-6 items-start`}>
        {sides.map((side, i) => (
          <div key={i} className="min-w-0" data-side={"ab"[i]}>
            {side ? <Head side={side} rows={rows} second={i === 1} /> : <NoResult id={ids[i]} query={queries[i]} />}
          </div>
        ))}
      </div>

      {sides.some(Boolean) && (
        <>
          <Rows title="Result" rows={rows.results} sides={sides} />
          <Drawings sides={sides} unit={unit} />
          <Loads sides={sides} unit={unit} />
          <Rows title="Inputs" rows={rows.inputs} sides={sides} />
          {rows.tasks.length > 0 && (
            <Rows
              title="Tasks that differ"
              rows={rows.tasks.slice(0, MAX_TASKS)}
              sides={sides}
              note={rows.tasks.length > MAX_TASKS ? `And ${rows.tasks.length - MAX_TASKS} more.` : null}
            />
          )}
        </>
      )}
    </main>
  );
}

// "Six-task example, cycle time 8 min against 6 min. The tasks are the same."
function summary([a, b], rows, unit, ids) {
  if (ids[0] === ids[1]) return "This is the same run on both sides.";
  const [nameA, nameB] = [a.model.title, b.model.title];
  const cycle = rows.results[0];
  const names = nameA === nameB ? nameA : `${nameA} against ${nameB}`;
  const cycles = cycle.differs ? `cycle time ${cycle.a} against ${cycle.b}` : `the same cycle time of ${formatDuration(a.model.cycleTime, unit)}`;
  return `${names}, ${cycles}. ${rows.tasks.length ? "The tasks are different." : "The tasks are the same."}`;
}

const Change = ({ children }) => (children ? <span className="num whitespace-nowrap rounded bg-tab px-1.5 font-semibold">{children}</span> : null);

// The name, the operators and the efficiency of one run.
function Head({ side, rows, second }) {
  const { run, model } = side;
  const operators = model.operators.length;
  return (
    <>
      <h2 className="break-words text-[26px] font-semibold leading-8">{runTitle(run)}</h2>
      <p className="flex flex-wrap items-baseline gap-x-4 text-[17px] leading-6 text-ink-muted">
        <span>
          {listDate(run.created_at)}, run <span className="font-mono text-[15px]">{shortId(run.run_id)}</span>
        </span>
        <Button variant="quiet" to={`/runs/${run.run_id}`} className="!text-[14px]">Open result</Button>
      </p>
      <div className="mt-5 flex flex-wrap items-end gap-x-9 gap-y-3 font-mono text-[14.5px] font-semibold leading-[21px]">
        <div className="flex items-end gap-4" data-metric="Operators">
          <span className="num font-serif text-[88px] font-medium leading-[72px]">{operators}</span>
          <span>
            {second && rows.operators.change && <span className="block"><Change>{rows.operators.change}</Change></span>}
            <span className="block">{operators === 1 ? "operator" : "operators"}</span>
            <span className="block">minimum {model.minStations ?? "–"}</span>
          </span>
        </div>
        <div className="flex items-end gap-4 pl-[9px]" data-metric="Efficiency">
          <span className="num font-serif">
            <MarkerNumber>{second ? rows.efficiency.b : rows.efficiency.a}</MarkerNumber>
          </span>
          <span>
            {second && rows.efficiency.change && <span className="block"><Change>{rows.efficiency.change}</Change></span>}
            <span className="block">efficiency</span>
          </span>
        </div>
      </div>
    </>
  );
}

// Why a side has no result.
function NoResult({ id, query }) {
  const { data: run, isPending, isError, error, isFetching, refetch } = query;
  const history = <Button to="/history">Choose in History</Button>;
  if (!id) {
    return <Message tone="info" title="No run chosen" actions={history}>Tick two runs in History to compare them.</Message>;
  }
  if (isPending) return <Loading>Loading the run...</Loading>;
  if (isError && isMissingRun(error)) {
    return (
      <Message tone="error" title="Run not found" actions={history} data-testid="run-not-found">
        It may have been deleted, or it belongs to another account.
      </Message>
    );
  }
  if (isError) {
    return (
      <Message
        tone="error"
        title="Can't load the run"
        actions={<Button disabled={isFetching} onClick={() => refetch()}>{isFetching ? "Loading..." : "Try again"}</Button>}
      >
        {error?.message ?? GENERIC_ERROR}
      </Message>
    );
  }
  return (
    <Message tone="info" title={runTitle(run)} actions={<Button to={`/runs/${id}`}>Open the run</Button>}>
      {run.status === "failed" ? "This run failed, so it has no result to compare." : "This run has no result yet."}
    </Message>
  );
}

// A band of the page: its title, then the two sides.
function Band({ title, note, children, ...rest }) {
  return (
    <section className="section-rule mt-8 pt-[22px]" {...rest}>
      <h2 className="mb-3 text-[24px] font-semibold leading-7">{title}</h2>
      {children}
      {note && <p className="mt-2.5 text-[17px] italic leading-6 text-ink-muted">{note}</p>}
    </section>
  );
}

function Rows({ title, rows, sides, note }) {
  return (
    <Band title={title} note={note} data-testid={`compare-${title.toLowerCase().replaceAll(" ", "-")}`}>
      <div className={COLUMNS}>
        {["a", "b"].map((key, i) => (
          <div key={key} className={`min-w-0 ${sides[i] ? "border-b border-rule" : ""}`}>
            {sides[i] &&
              rows.map((r) => (
                <div
                  key={r.label}
                  data-metric={r.label}
                  data-differs={r.differs || undefined}
                  className={`flex min-h-[39px] items-center justify-between gap-4 border-t border-rule px-3 py-1.5 font-mono text-[14.5px] font-medium leading-5 ${r.differs ? "bg-tab" : ""}`}
                >
                  <span className={r.differs ? "font-semibold" : "text-ink-muted"}>{r.label}</span>
                  <span className="num min-w-0 break-words text-right">
                    {key === "b" && r.change && <span className="mr-4 whitespace-nowrap">{r.change}</span>}
                    <b className="font-bold">{r[key]}</b>
                  </span>
                </div>
              ))}
          </div>
        ))}
      </div>
    </Band>
  );
}

// Both drawings at the same scale. Side by side when both fit; a long line needs the full width, so then one under the other.
function Drawings({ sides, unit }) {
  const [ref, width] = useWidth();
  const models = sides.map((side) => side?.model);
  const shown = models.filter(Boolean);
  const column = (width - 56) / 2;
  const beside = shown.every((m) => !isWide(m) && buildScene(m, { width: column, unit }).width <= column);
  const same = shown.length === 2 && sceneMode(shown[0]) === sceneMode(shown[1]);
  return (
    <Band
      title="Line"
      note={same ? "Both lines are drawn at the same scale: a stack twice as high is twice the time." : "The height of a stack is its share of the cycle time."}
      data-testid="compare-lines"
    >
      <div ref={ref} className={beside ? `${COLUMNS} items-start` : "space-y-8"}>
        {width > 0 &&
          models.map((model, i) =>
            model ? (
              <div key={i} className="min-w-0">
                {!beside && <h3 className="mb-1 text-[20px] font-semibold leading-6">{`${i ? "Right" : "Left"}: ${model.title}`}</h3>}
                <LineScene model={model} unit={unit} scaleWith={same ? models[1 - i] : null} note={false} readOnly />
              </div>
            ) : (
              beside && <div key={i} />
            ),
          )}
      </div>
    </Band>
  );
}

function Loads({ sides, unit }) {
  const cycles = sides.filter(Boolean).map(({ model }) => formatDuration(model.cycleTime, unit));
  const cycle = new Set(cycles).size === 2 ? `${cycles[0]} on the left, ${cycles[1]} on the right` : cycles[0];
  return (
    <Band title="Operator load" note={`A full bar is the cycle time: ${cycle}. Hatched is idle time.`} data-testid="compare-load">
      <div className={`${COLUMNS} items-start`}>
        {sides.map((side, i) => (
          <div key={i} className={`min-w-0 ${side?.model.operators.length > 12 ? "columns-2 gap-8" : ""}`}>
            {side?.model.operators.map((op) => (
              <div key={op.n} className="grid h-9 break-inside-avoid grid-cols-[42px_minmax(0,1fr)_52px] items-center font-mono text-[14px] font-medium" data-bar={op.label}>
                <b className="font-bold">{op.label}</b>
                <LoadBar share={op.loadPct} className="h-5" />
                <span className="num text-right">{Math.round((op.loadPct ?? 0) * 100)}%</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Band>
  );
}

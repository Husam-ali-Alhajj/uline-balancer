import { useNavigate } from "react-router-dom";
import ExampleRunStatus from "../components/dashboard/ExampleRunStatus.jsx";
import Button from "../components/ui/Button.jsx";
import { PageTitle } from "../components/ui/Section.jsx";
import { examples } from "../examples/index.js";
import { useExampleRun } from "../hooks/useExampleRun.js";
import { formatDuration, num, resolveUnit } from "../lib/format.js";
import { formFromRequest } from "../lib/taskForm.js";
import { useBalanceStore } from "../state/BalanceStore.jsx";

// The Examples page (docs/design-v2/screens/09-examples): ready-made inputs to run or to open in the form.
export default function ExamplesPage() {
  const navigate = useNavigate();
  const { setForm } = useBalanceStore();
  const run = useExampleRun();

  const openInForm = (example) => {
    setForm(formFromRequest(example.input));
    navigate("/balance");
  };

  return (
    <main>
      <PageTitle sub="Run one as it is, or open it in the form to change it.">Examples</PageTitle>
      <div className="mt-5">
        {examples.map((example) => (
          <ExampleRow key={example.id} example={example} run={run} onOpen={() => openInForm(example)} />
        ))}
      </div>
    </main>
  );
}

function ExampleRow({ example, run, onOpen }) {
  const { id, name, description, source, instance, input } = example;
  const starting = run.pending && run.source === id;
  const cycleTime = formatDuration(instance.cycle_time, resolveUnit("auto", instance.cycle_time));
  return (
    <section className="border-t border-rule py-[22px]" data-testid={`example-${id}`}>
      <div className="grid grid-cols-[190px_minmax(0,1fr)_270px_auto] items-center gap-[34px]">
        <LinePicture operators={instance.min_stations} />
        <div>
          <h2 className="text-[25px] font-semibold leading-[30px]">{name}</h2>
          <p className="mt-1 text-[18.5px] leading-[26px] text-ink-muted">{description}</p>
          <p className="mt-1.5 text-[16px] italic leading-[22px] text-ink-muted">Source: {source}</p>
        </div>
        <p className="num font-mono text-[14.5px] font-medium leading-6 text-ink-muted [&_b]:font-bold [&_b]:text-ink">
          {num(instance.task_count)} tasks, cycle time <b>{cycleTime}</b>
          <br />
          at least <b>{num(instance.min_stations)} operators</b>
        </p>
        <div className="flex gap-2.5">
          <Button variant="primary" aria-label={`Run ${name}`} disabled={run.disabled} onClick={() => run.start(id, input)}>
            {starting ? "Starting..." : "Run"}
          </Button>
          <Button aria-label={`Open ${name} in the form`} onClick={onOpen}>
            Open in the form
          </Button>
        </div>
      </div>
      <div className="mt-4 max-w-xl empty:hidden">
        <ExampleRunStatus example={run} source={id} />
      </div>
    </section>
  );
}

// The U from above, with a dot for each operator of the minimum, 9 in a row.
const U = "M4 12H150A30 34 0 0 1 150 80H4";
const PER_ROW = 9;
function LinePicture({ operators }) {
  const rows = Math.ceil(operators / PER_ROW);
  const dots = Array.from({ length: operators }, (_, i) => {
    const row = Math.floor(i / PER_ROW);
    const inRow = Math.min(PER_ROW, operators - row * PER_ROW);
    return [88 + ((i % PER_ROW) - (inRow - 1) / 2) * 13, 46 + (row - (rows - 1) / 2) * 15];
  });
  return (
    <svg aria-hidden="true" viewBox="0 0 190 92" width="190" height="92" className="block">
      <path d={U} fill="none" stroke="var(--ink)" strokeWidth="13" />
      <path d={U} fill="none" stroke="var(--floor)" strokeWidth="10" />
      {dots.map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r="4.6" fill="var(--ink)" />)}
    </svg>
  );
}

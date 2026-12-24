import { useNavigate } from "react-router-dom";
import Card from "../components/dashboard/Card.jsx";
import ExampleRunStatus from "../components/dashboard/ExampleRunStatus.jsx";
import { examples } from "../examples/index.js";
import { useExampleRun } from "../hooks/useExampleRun.js";
import { formatDuration, num, resolveUnit } from "../lib/format.js";
import { formFromRequest } from "../lib/taskForm.js";
import { useBalanceStore } from "../state/BalanceStore.jsx";

// The Examples page: ready-made inputs to open in the form or run, for guests and signed-in users.
export default function ExamplesPage() {
  const navigate = useNavigate();
  const { setForm } = useBalanceStore();
  const run = useExampleRun();

  const openInForm = (example) => {
    setForm(formFromRequest(example.input));
    navigate("/balance");
  };

  return (
    <main className="flex flex-col gap-5">
      <div>
        <h1 className="page-title">Examples</h1>
        <p className="mt-1 text-sm text-text-2">Open an example in the form to change it, or run it as it is.</p>
      </div>
      <div className="grid grid-cols-2 gap-5">
        {examples.map((example) => (
          <ExampleCard key={example.id} example={example} run={run} onOpen={() => openInForm(example)} />
        ))}
      </div>
    </main>
  );
}

function ExampleCard({ example, run, onOpen }) {
  const { id, name, description, source, instance, input } = example;
  const starting = run.pending && run.source === id;
  return (
    <Card title={name} testId={`example-${id}`}>
      <div className="flex flex-col gap-3.5 px-5 pb-4">
        <p className="text-[14.5px] text-text-2">{description}</p>
        <dl className="grid grid-cols-[1fr_1.1fr_1.5fr] rounded border border-border">
          <Fact label="Tasks" value={num(instance.task_count)} />
          <Fact label="Cycle time" value={formatDuration(instance.cycle_time, resolveUnit("auto", instance.cycle_time))} />
          <Fact label="Minimum operators" value={num(instance.min_stations)} />
        </dl>
        <p className="text-[13.5px] text-text-2">Source: {source}</p>
        <div className="flex gap-2">
          <button
            type="button"
            aria-label={`Run ${name}`}
            disabled={run.disabled}
            onClick={() => run.start(id, input)}
            className="btn inline-flex h-10 items-center rounded border border-teal bg-teal px-3.5 text-sm font-medium text-white disabled:opacity-60"
          >
            {starting ? "Starting..." : "Run"}
          </button>
          <button
            type="button"
            aria-label={`Open ${name} in the form`}
            onClick={onOpen}
            className="btn inline-flex h-10 items-center rounded border border-[#BFCBD1] bg-white px-3.5 text-sm font-medium"
          >
            Open in the form
          </button>
        </div>
        <ExampleRunStatus example={run} source={id} />
      </div>
    </Card>
  );
}

function Fact({ label, value }) {
  return (
    <div className="border-l border-border px-3.5 py-2.5 first:border-l-0">
      <dt className="text-[13.5px] text-text-2">{label}</dt>
      <dd className="num mt-0.5 text-lg font-semibold leading-tight">{value}</dd>
    </div>
  );
}

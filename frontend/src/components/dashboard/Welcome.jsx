import { formatDuration, resolveUnit } from "../../lib/format.js";
import { toRunModel } from "../../lib/runModel.js";
import exampleRun from "../../mocks/fixtures/six_task.json"; // a saved real run, bundled as data (no mock API)
import MetricCards from "../MetricCards.jsx";
import LineScene from "../line/LineScene.jsx";
import Card from "./Card.jsx";
import ExampleRunStatus from "./ExampleRunStatus.jsx";

// What a visitor without runs sees on the Dashboard: how the app works, and a real result to look at.
const model = toRunModel(exampleRun);
const unit = resolveUnit("auto", model.cycleTime);
const DIAGRAM_W = 640;

const STEPS = [
  ["Enter tasks and line settings", "Task times, predecessors, working time and daily production."],
  ["Run the balancer", "The genetic algorithm looks for the fewest operators within the cycle time."],
  ["Read the result", "The line drawing, the metrics and the recommendations."],
];

export default function Welcome({ example }) {
  return (
    <>
      <Card title="How it works" testId="how-it-works">
        <ol className="grid grid-cols-3 pb-4 pt-1">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="flex gap-3 border-l border-border px-5 first:border-l-0">
              <span className="flex h-6 w-6 flex-none items-center justify-center rounded-[5px] bg-sel font-mono text-[14px] font-semibold text-teal" aria-hidden="true">
                {i + 1}
              </span>
              <div>
                <h3 className="text-sm font-medium leading-6">{title}</h3>
                <p className="text-[14px] text-text-2">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <Card title="Example result" note={`${model.taskCount} tasks, cycle time ${formatDuration(model.cycleTime, unit)}`} testId="example-result">
        <div className="flex flex-col gap-4 px-5 pb-4 pt-1">
          <MetricCards model={model} unit={unit} report />
          <div className="grid grid-cols-[minmax(0,640px)_minmax(0,1fr)] items-center gap-8">
            <LineScene model={model} unit={unit} fixedWidth={DIAGRAM_W} />
            <div className="flex max-w-sm flex-col items-start gap-3">
              <h3 className="text-sm font-semibold">Reading the diagram</h3>
              <p className="text-[14.5px] leading-normal text-text-2">
                Parts enter on the left, follow the U and leave at the back. Each block is one minute of work. Each operator (W) stands in the
                middle and can serve workstations (S) on both sides of the line.
              </p>
              <button
                type="button"
                disabled={example.disabled}
                onClick={() => example.start("preview")}
                className="btn inline-flex h-10 items-center rounded border border-teal bg-teal px-3.5 text-sm font-medium text-white disabled:opacity-60"
              >
                {example.pending ? "Starting..." : "Try it yourself"}
              </button>
              <ExampleRunStatus example={example} source="preview" />
            </div>
          </div>
        </div>
      </Card>
    </>
  );
}

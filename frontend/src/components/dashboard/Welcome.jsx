import { resolveUnit } from "../../lib/format.js";
import { toRunModel } from "../../lib/runModel.js";
import exampleRun from "../../mocks/fixtures/six_task.json"; // a saved real run, bundled as data (no mock API)
import LineScene from "../line/LineScene.jsx";
import { Section } from "../ui/Section.jsx";
import QuickActions from "./QuickActions.jsx";

// What a visitor without runs sees (docs/design-v2/screens/07-dashboard-guest): the ways to start, a real result to look at,
// and how the app works. example: useExampleRun().
const model = toRunModel(exampleRun);
const unit = resolveUnit("auto", model.cycleTime);

const STEPS = [
  ["Enter tasks and settings", "Task times, what comes before what, working time and daily production."],
  ["Run the balancer", "The genetic algorithm looks for the fewest operators within the cycle time."],
  ["Read the result", "The line in 3D, the load of each operator and what to improve."],
];

export default function Welcome({ example }) {
  return (
    <>
      <QuickActions example={example} />
      <div className="section-rule mt-6 grid grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)] gap-11 pt-[22px]">
        <Section title="An example result" data-testid="example-result">
          <LineScene model={model} unit={unit} readOnly />
        </Section>
        <ol className="flex flex-col gap-[30px] pt-1" aria-label="How it works" data-testid="how-it-works">
          {STEPS.map(([title, text], i) => (
            <li key={title}>
              <span className="block text-[54px] font-medium leading-[50px]" aria-hidden="true">{i + 1}</span>
              <h3 className="mt-2 text-[21px] font-semibold leading-[26px]">{title}</h3>
              <p className="mt-1 text-[17.5px] leading-[25px] text-ink-muted">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}

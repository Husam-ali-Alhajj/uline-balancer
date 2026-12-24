import Card from "../components/dashboard/Card.jsx";
import UDiagram from "../components/UDiagram.jsx";
import { formatDuration, num, pct } from "../lib/format.js";
import { toRunModel } from "../lib/runModel.js";
import exampleRun from "../mocks/fixtures/six_task.json"; // a saved real run, bundled as data (no mock API)

// The Method page: how the balancer works. Content only from MASTER.md (sections 4 and 5), docs/GA_DESIGN.md,
// backend/app/ga/baseline.py, backend/app/ml/rule_based.py and backend/ml_training/MODEL_DEFINITION.md.
// If a formula or a default changes there, change it here. The example values come from the six-task run.
const model = toRunModel(exampleRun);
const m = model.metrics;
const DIAGRAM_W = 560;
const names = (list) => list.map((op) => op.label).join(", ") || "None";
const TIMES = exampleRun.result.solution.stations.flatMap((s) => s.tasks).sort((a, b) => a.name.localeCompare(b.name));

const STj = <>ST<sub>j</sub></>;
const STmax = <>ST<sub>max</sub></>;
const Ij = <>I<sub>j</sub></>;
const Nmin = <>N<sub>min</sub></>;
const sumJ = <>Σ<sub>j</sub></>;

const GA_STEPS = [
  ["Chromosome", "One candidate solution: a list of all task names, each exactly once. The order is a priority list."],
  [
    "Decoder",
    "Turns the list into operators. It opens an operator with C minutes, adds the first task in the list that the U-line rule allows and that fits, and repeats until nothing fits. Then it opens the next operator. Every list gives a valid line.",
  ],
  [
    "First generation",
    "Random lists, plus one list with the largest task first.",
  ],
  ["Selection", "Tournament: draw a few lists at random and keep the one with the lowest fitness. Done twice, for two parents."],
  [
    "Crossover",
    "Order crossover: the child keeps a slice of the first parent, and the other tasks follow in the second parent's order. Without crossover, the child is a copy of the first parent.",
  ],
  ["Mutation", "With a small probability, two tasks in the child swap places."],
  ["Elitism", "The best lists go to the next generation unchanged."],
  [
    "Stopping",
    "The run stops at the time limit, after a number of generations in a row without improvement, or at the maximum number of generations. The answer is the best solution found so far.",
  ],
  ["Seed", "The number that starts the random draws. The same input, settings and seed give the same result, unless the time limit stops the run."],
];

const PARAMETERS = [
  ["Population size", "50", "Lists per generation"],
  ["Generations (max)", "100", "Generations after the first one"],
  ["Crossover rate", "0.8", "Chance that a child comes from crossover"],
  ["Mutation rate", "0.1", "Chance of one swap per child"],
  ["Elitism count", "2", "Best lists copied unchanged"],
  ["Tournament size", "3", "Lists drawn per tournament"],
  ["Stagnation limit", "30", "Generations without improvement before stopping"],
  ["Time limit", "60 s", "Longest run time"],
  ["Seed", "Random", "Drawn for each run when left empty"],
];

const METRICS = [
  ["Efficiency", <>E = Σt / (N × C)</>, pct(m.efficiency), "Share of the operators' time spent on work. Higher is better."],
  ["Balance delay", <>d = 1 − E</>, pct(m.balance_delay), "Share of the operators' time that is idle. Lower is better."],
  ["Total idle time", <>TIT = N × C − Σt</>, formatDuration(m.total_idle_time, "min"), "Idle minutes of all operators together in one cycle."],
  [
    "Smoothness index",
    <>SI = √( {sumJ} ({STmax} − {STj})² )</>,
    formatDuration(m.smoothness_index, "min"),
    "Differences from the busiest operator. Lower is smoother; 0 means equal workloads.",
  ],
  [
    "Idle-time variation",
    <>LV = √( {sumJ} (C − {STj})² / N )</>,
    formatDuration(m.idle_time_variation, "min"),
    "Typical idle time per operator, with long idle times counting more. Lower is better.",
  ],
  [
    "Gap to minimum",
    <>Gap = (N − {Nmin}) / {Nmin}</>,
    pct(m.gap_to_minimum),
    <>Operators above the theoretical minimum. 0% means {Nmin} is reached, which is not always possible.</>,
  ],
  [
    "Full operator",
    <>{Ij} = C − {STj} = 0</>,
    names(model.operators.filter((op) => op.isFull)),
    "Works the whole cycle time, no slack.",
  ],
  [
    "Bottleneck operator",
    <>{STj} = {STmax} &lt; C</>,
    names(model.operators.filter((op) => op.isBottleneck)),
    "The busiest operator, or several when they tie, when no operator is full.",
  ],
  [
    "High-idle operator",
    <>{Ij} &gt; 20% of C</>,
    names(model.operators.filter((op) => op.isHighIdle)),
    "Has room for more work, or could be merged with a neighbour.",
  ],
];

const RULES = [
  ["Minimum operators reached", <>N = {Nmin}</>],
  ["Above the minimum", <>N &gt; {Nmin}</>],
  ["High idle operator", <>{Ij} &gt; 20% of C</>],
  ["Long task", <>t &gt; 80% of C</>],
  ["Well balanced", <>E ≥ 90%</>],
];

const ISSUES = [
  ["Bottleneck", "One operator is at least 95% loaded, and at least 15 points above the median operator."],
  ["High idle", "Balance delay is at least 10%, and at least one operator is idle more than 20% of C."],
  ["Extra operator", <>N is above {Nmin}, with no single operator to blame.</>],
  ["None", "None of the above."],
];

export default function MethodPage() {
  return (
    <main className="flex flex-col gap-5">
      <div>
        <h1 className="page-title">Method</h1>
        <p className="mt-1 text-sm text-text-2">
          How a line is balanced and how to read the result. All times are in minutes.
        </p>
      </div>

      <Card title="1. The U-shaped line" note="Six-task example" testId="method-u-line">
        <div className="grid grid-cols-[560px_minmax(0,1fr)] items-center gap-8 px-5 pb-4 pt-1">
          <UDiagram operators={model.operators} report fixedWidth={DIAGRAM_W} />
          <div className="flex max-w-[68ch] flex-col gap-3">
            <Text>
              The line is bent into a U, so its start and end are close together. The <b>front</b> side is where parts
              enter and the <b>back</b> side is where they leave. One operator can serve both.
            </Text>
            <div>
              <Sub>The U-line rule</Sub>
              <Text>A task can be given to the current operator when:</Text>
              <ul className="mt-1 list-disc pl-5 text-[14.5px] leading-normal text-text-2">
                <li>all its predecessors are already assigned (front side), or</li>
                <li>all its successors are already assigned (back side).</li>
              </ul>
            </div>
            <Text>
              <b>W1, W2, ...</b> are operators. An operator&apos;s tasks must fit in the cycle time.{" "}
              <b>S1, S2, ...</b> are workstations: the tasks of one operator on one side of the line.
            </Text>
            <Text>In the example, W1 does the first task (A) at the front and the last task (F) at the back.</Text>
          </div>
        </div>
      </Card>

      <Card title="2. Line settings" note="Six-task example" testId="method-settings">
        <div className="grid grid-cols-2 pb-4 pt-1">
          <Worked
            title="Cycle time"
            formula="C = (working time − break time) / production"
            example={`(480 − 0) / 60 = ${formatDuration(model.cycleTime, "min")}`}
          >
            The most work one operator can do on each unit. Working time and break time are per day, and so is
            production.
          </Worked>
          <Worked
            title="Minimum operators"
            formula={<>{Nmin} = ceil(Σt / C)</>}
            example={
              <>
                {`Σt = ${TIMES.map((t) => num(t.time)).join(" + ")} = ${num(model.totalWork)}`}
                <br />
                {Nmin}
                {` = ceil(${num(model.totalWork)} / ${num(model.cycleTime)}) = ${model.minStations}`}
              </>
            }
          >
            Σt is the total work of all tasks, and ceil rounds up. No line can use fewer operators, but precedence and
            task sizes can make this number unreachable.
          </Worked>
        </div>
        <p className="border-t border-border px-5 py-3 text-sm text-text-2">
          Task times can be entered in minutes or seconds; the balancer works in minutes.
        </p>
      </Card>

      <Card title="3. The genetic algorithm" testId="method-ga">
        <div className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-start gap-8 px-5 pb-4 pt-1">
          <div>
            <Text>
              The algorithm keeps a group of candidate solutions and improves it generation by generation.
            </Text>
            <dl className="mt-2">
              {GA_STEPS.map(([term, text]) => (
                <div key={term} className="grid grid-cols-[120px_minmax(0,1fr)] gap-3 border-t border-border py-2 text-[14.5px] leading-normal">
                  <dt className="font-medium">{term}</dt>
                  <dd className="text-text-2">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="flex flex-col gap-4">
            <div className="rounded border border-border p-3.5">
              <Sub>Fitness (lower is better)</Sub>
              <Formula>F = N + SI / (N × C)</Formula>
              <Text>
                N is the number of operators and SI the smoothness index (section 4). The second part is always below
                1, so fewer operators always wins; a smoother workload decides between equal numbers of operators.
              </Text>
              <Example>
                {`F = 3 + 1 / (3 × 8) = ${exampleRun.result.ga.best_fitness}`}
              </Example>
            </div>
            <div className="overflow-hidden rounded border border-border">
              <table className="data-table" data-testid="method-parameters">
                <thead>
                  <tr>
                    <th scope="col" className="text-left">Parameter</th>
                    <th scope="col" className="text-right">Default</th>
                    <th scope="col" className="text-left">Meaning</th>
                  </tr>
                </thead>
                <tbody>
                  {PARAMETERS.map(([name, value, meaning]) => (
                    <tr key={name}>
                      <th scope="row" className="whitespace-nowrap text-left font-medium">{name}</th>
                      <td className="num whitespace-nowrap text-right font-mono">{value}</td>
                      <td className="text-text-2">{meaning}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Text>
              Population size, generations and the seed can be changed under the advanced settings of Balance a line.
            </Text>
          </div>
        </div>
      </Card>

      <Card title="4. Metrics" testId="method-metrics">
        <p className="px-5 pb-3 text-[14.5px] leading-normal text-text-2">
          N = operators used, C = cycle time, Σt = total work, {STj} = work of operator j, {STmax} = the largest {STj},{" "}
          {Ij} = idle time of operator j. Total idle time, smoothness index and idle-time
          variation are times: they are shown in seconds (× 60) when the run is shown in seconds.
        </p>
        <table className="data-table border-t border-border" data-testid="method-metrics-table">
          <thead>
            <tr>
              <th scope="col" className="w-[16%] text-left">Metric</th>
              <th scope="col" className="w-[29%] text-left">Formula</th>
              <th scope="col" className="w-[13%] text-left">Six-task example</th>
              <th scope="col" className="text-left">How to read it</th>
            </tr>
          </thead>
          <tbody>
            {METRICS.map(([name, formula, value, reading]) => (
              <tr key={name}>
                <th scope="row" className="text-left font-medium">{name}</th>
                <td className="whitespace-nowrap font-mono">{formula}</td>
                <td className="num font-mono">{value}</td>
                <td className="text-text-2">{reading}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card title="5. Baseline" testId="method-baseline">
        <div className="flex max-w-[90ch] flex-col gap-2 px-5 pb-4">
          <Text>
            <b>Largest task first</b> is a simple method to compare with. Each operator takes the largest task that the
            U-line rule allows and that still fits. There is no search.
          </Text>
          <Text>
            It is solved on the same input, and the result page shows both operator counts, for example &quot;Baseline{" "}
            {model.baseline.num_stations} operators, balancer {model.numStations}&quot;.
          </Text>
          <Text>
            The genetic algorithm starts with this solution in its first generation, so it can never end up worse. What
            matters is the improvement.
          </Text>
        </div>
      </Card>

      <Card title="6. Recommendations" testId="method-recommendations">
        <div className="grid grid-cols-2 gap-8 px-5 pb-4 pt-1">
          <div>
            <Sub>Rule-based (default)</Sub>
            <Text>Fixed rules read the finished result. Each one that applies adds a recommendation.</Text>
            <Definitions rows={RULES} mono />
          </div>
          <div>
            <Sub>Main-issue model (optional)</Sub>
            <Text>
              A small decision tree names one main issue, shown before the rule-based recommendations. It is off by
              default. It was trained to copy these rules, where the first match wins:
            </Text>
            <Definitions rows={ISSUES} />
            <p className="mt-2 text-[13.5px] leading-normal text-text-2">
              Except for the 20% limit, these limits are provisional and not yet confirmed by the industrial engineering
              team.
            </p>
          </div>
        </div>
        <p className="border-t border-border px-5 py-3 text-[14.5px] text-text-2">
          Both only read the result; neither changes the line.
        </p>
      </Card>
    </main>
  );
}

function Text({ children }) {
  return <p className="text-[14.5px] leading-normal text-text-2 [&_b]:font-semibold [&_b]:text-text">{children}</p>;
}

function Sub({ children }) {
  return <h3 className="mb-1 text-sm font-medium">{children}</h3>;
}

function Formula({ children }) {
  return <p className="my-2 rounded bg-surf2 px-3 py-2 font-mono text-[14.5px]">{children}</p>;
}

function Example({ children }) {
  return (
    <p className="mt-2 text-[14.5px]">
      <span className="text-text-2">Example: </span>
      <span className="num font-mono">{children}</span>
    </p>
  );
}

function Worked({ title, formula, example, children }) {
  return (
    <div className="border-l border-border px-5 first:border-l-0">
      <Sub>{title}</Sub>
      <Formula>{formula}</Formula>
      <Text>{children}</Text>
      <Example>{example}</Example>
    </div>
  );
}

function Definitions({ rows, mono = false }) {
  return (
    <dl className="mt-2">
      {rows.map(([term, text]) => (
        <div
          key={term}
          className={`grid gap-3 border-t border-border py-2 text-[14.5px] leading-normal ${
            mono ? "grid-cols-[210px_minmax(0,1fr)]" : "grid-cols-[120px_minmax(0,1fr)]"
          }`}
        >
          <dt className="font-medium">{term}</dt>
          <dd className={mono ? "font-mono" : "text-text-2"}>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

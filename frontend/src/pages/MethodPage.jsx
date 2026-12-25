import { useEffect, useState } from "react";
import ExampleLine from "../components/line/ExampleLine.jsx";
import { DataTable } from "../components/ui/DataTable.jsx";
import { PageTitle } from "../components/ui/Section.jsx";
import { formatDuration, num, pct } from "../lib/format.js";
import { toRunModel } from "../lib/runModel.js";
import exampleRun from "../mocks/fixtures/six_task.json"; // a saved real run, bundled as data (no mock API)

// The Method page (docs/design-v2/screens/12-method): how the balancer works. Content only from MASTER.md (sections 4 and 5), docs/GA_DESIGN.md,
// backend/app/ga/baseline.py, backend/app/services/whatif.py, backend/app/ml/rule_based.py and backend/ml_training/MODEL_DEFINITION.md.
// If a formula or a default changes there, change it here. The example values come from the six-task run.
const model = toRunModel(exampleRun);
const m = model.metrics;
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

const WHAT_IFS = [
  ["Working time and production", "Each one is changed by 10% and 20%, up and down, one change at a time. A table shows every tested change next to the current settings and marks the most efficient one."],
  ["Split a task", "Each of the three largest tasks is split into two equal halves. A split is suggested only if it saves an operator."],
  ["Move a task", "One task moves to the operator with the most idle time. A move is suggested only if the U-line rule and the cycle time allow it and the workload becomes more even."],
  ["Shorter breaks", "Breaks 10 and 20 minutes shorter, and no break, are tested. The smallest cut that saves an operator is suggested."],
  ["One operator fewer", "The highest production per day that one operator fewer can handle, down to 20% below today's."],
  ["Highest production", "The highest production per day that the current number of operators can handle."],
  ["Run the GA again", "When a quick check finds a line with fewer operators for the same settings, a run with stronger GA settings is suggested."],
  ["Why extra operators are needed", <>When N is above {Nmin}, this says how many of the extra operators the task sizes make unavoidable.</>],
];

const SECTIONS = [
  ["u-line", "1. The U-shaped line"],
  ["settings", "2. Line settings"],
  ["ga", "3. The genetic algorithm"],
  ["metrics", "4. Metrics"],
  ["baseline", "5. Baseline"],
  ["recommendations", "6. Recommendations"],
  ["what-if", "7. What-if recommendations"],
];

export default function MethodPage() {
  const current = useCurrentSection();
  return (
    <main className="grid grid-cols-[250px_minmax(0,1fr)] gap-14 [&_sub]:text-[12px]">
      <nav aria-label="Sections" className="sticky top-[96px] self-start pt-2">
        {SECTIONS.map(([id, title]) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={id === current ? "true" : undefined}
            className={`block border-b border-rule py-[9px] text-[18px] leading-6 ${id === current ? "font-semibold" : "text-ink-muted hover:text-ink"}`}
          >
            {title}
          </a>
        ))}
      </nav>

      <div className="min-w-0">
        <PageTitle sub="How a line is balanced and how to read the result. All times are in minutes.">Method</PageTitle>

        <Part index={0}>
          <Text>
            The line is bent into a U, so its start and end are close together. The <b>front</b> side is where parts
            enter and the <b>back</b> side is where they leave. One operator can serve both.
          </Text>
          <div className="my-4">
            <ExampleLine />
          </div>
          <div className="grid grid-cols-2 gap-11">
            <div>
              <Sub>The U-line rule</Sub>
              <Text>A task can be given to the current operator when:</Text>
              <ul className="mt-1 list-disc pl-6 text-[18.5px] leading-[28px]">
                <li>all its predecessors are already assigned (front side), or</li>
                <li>all its successors are already assigned (back side).</li>
              </ul>
            </div>
            <div className="flex flex-col gap-3">
              <Text>
                <b>W1, W2, ...</b> are operators. An operator&apos;s tasks must fit in the cycle time.{" "}
                <b>S1, S2, ...</b> are workstations: the tasks of one operator on one side of the line.
              </Text>
              <Text>In the example, W1 does the first task (A) at the front and the last task (F) at the back.</Text>
            </div>
          </div>
        </Part>

        <Part index={1}>
          <div className="grid grid-cols-2 gap-[22px]">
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
          <Note>Task times can be entered in minutes or seconds; the balancer works in minutes.</Note>
        </Part>

        <Part index={2}>
          <Text>The algorithm keeps a group of candidate solutions and improves it generation by generation.</Text>
          <Definitions rows={GA_STEPS} />
          <div className="mt-7">
            <Worked title="Fitness (lower is better)" formula="F = N + SI / (N × C)" example={`F = 3 + 1 / (3 × 8) = ${exampleRun.result.ga.best_fitness}`}>
              N is the number of operators and SI the smoothness index (section 4). The second part is always below 1, so
              fewer operators always wins; a smoother workload decides between equal numbers of operators.
            </Worked>
          </div>
          <div className="mt-7">
            <DataTable
              data-testid="method-parameters"
              columns={[{ label: "Parameter", className: "w-[27%]" }, { label: "Default", className: "w-[16%]" }, { label: "Meaning" }]}
            >
              {PARAMETERS.map(([name, value, meaning]) => (
                <tr key={name}>
                  <Term>{name}</Term>
                  <td className="num">{value}</td>
                  <Words>{meaning}</Words>
                </tr>
              ))}
            </DataTable>
          </div>
          <Note>Population size, generations and the seed can be changed under the advanced settings of Balance a line.</Note>
        </Part>

        <Part index={3}>
          <Text>
            N = operators used, C = cycle time, Σt = total work, {STj} = work of operator j, {STmax} = the largest {STj},{" "}
            {Ij} = idle time of operator j. Total idle time, smoothness index and idle-time variation are times: they are
            shown in seconds (× 60) when the run is shown in seconds.
          </Text>
          <div className="mt-5">
            <DataTable
              data-testid="method-metrics-table"
              columns={[
                { label: "Metric", className: "w-[18%]" },
                { label: "Formula", className: "w-[31%]" },
                { label: "Six-task example", className: "w-[14%]" },
                { label: "How to read it" },
              ]}
            >
              {METRICS.map(([name, formula, value, reading]) => (
                <tr key={name}>
                  <Term>{name}</Term>
                  <td className="whitespace-nowrap">{formula}</td>
                  <td className="num">{value}</td>
                  <Words>{reading}</Words>
                </tr>
              ))}
            </DataTable>
          </div>
        </Part>

        <Part index={4}>
          <div className="flex flex-col gap-3">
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
        </Part>

        <Part index={5}>
          <div className="grid grid-cols-2 gap-11">
            <div>
              <Sub>Fixed rules (default)</Sub>
              <Text>Fixed rules read the finished result. Each one that applies adds a recommendation.</Text>
              <Definitions rows={RULES} formulas />
            </div>
            <div>
              <Sub>Main-issue model (optional)</Sub>
              <Text>
                A small decision tree names one main issue, shown before the ones from the fixed rules. It is off by
                default. It was trained to copy these rules, where the first match wins:
              </Text>
              <Definitions rows={ISSUES} />
              <Note>
                Except for the 20% limit, these limits are provisional and not yet confirmed by the industrial engineering
                team.
              </Note>
            </div>
          </div>
          <Note>Both only read the result; neither changes the line.</Note>
        </Part>

        <Part index={6}>
          <div className="flex flex-col gap-3">
            <Text>
              After the line is balanced, the app tries some changes and reports what happens. Changes to working time and
              production, and task splits, are solved again with a smaller, faster genetic algorithm. These recommendations
              come first, ordered by operators saved, then by the gain in efficiency.
            </Text>
            <Definitions rows={WHAT_IFS} wide />
            <Text>
              <b>Skipped changes.</b> A change that makes the cycle time shorter than the longest task is skipped, because
              that task would no longer fit any operator. So is one that makes the cycle time longer than the total work, or
              the working day longer than 24 hours.
            </Text>
            <Text>
              <b>Time budget.</b> The checks may take up to 5 seconds by default, so a result can appear that much later.
              Checks that do not fit are skipped, and the recommendation says so.
            </Text>
          </div>
          <Note>The smaller search can miss a better line, so a change may turn out better than shown.</Note>
        </Part>
      </div>
    </main>
  );
}

// The section being read: the last one whose title has reached the upper part of the window (the last one at the end).
// A link to a section (/method#metrics) goes there once the page is drawn.
function useCurrentSection() {
  const [current, setCurrent] = useState(SECTIONS[0][0]);
  useEffect(() => {
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    const update = () => {
      const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const reached = SECTIONS.filter(([id]) => document.getElementById(id).getBoundingClientRect().top < 200);
      setCurrent((atEnd ? SECTIONS.at(-1) : (reached.at(-1) ?? SECTIONS[0]))[0]);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return current;
}

function Part({ index, children }) {
  const [id, title] = SECTIONS[index];
  return (
    <section id={id} className="scroll-mt-5 pt-[34px] first-of-type:pt-[26px]" data-testid={`method-${id}`}>
      <h2 className="mb-3 text-[30px] font-semibold leading-9">{title}</h2>
      {children}
    </section>
  );
}

function Text({ children }) {
  return <p className="max-w-[820px] text-[18.5px] leading-[28px] [&_b]:font-semibold">{children}</p>;
}

function Sub({ children }) {
  return <h3 className="mb-1 text-[20px] font-semibold leading-6">{children}</h3>;
}

function Note({ children }) {
  return <p className="mt-3 text-[17px] italic leading-6 text-ink-muted">{children}</p>;
}

// A formula, its example and what it means, in a box.
function Worked({ title, formula, example, children }) {
  return (
    <div className="rounded-box border-[1.5px] border-ink bg-card px-[22px] py-[18px]">
      <Sub>{title}</Sub>
      <p className="mt-1.5 font-mono text-[16px] font-medium leading-7">{formula}</p>
      <p className="num mt-1 font-mono text-[14px] font-medium leading-[22px] text-ink-muted">{example}</p>
      <p className="mt-2.5 text-[17.5px] leading-[25px] text-ink-muted">{children}</p>
    </div>
  );
}

const Term = ({ children }) => (
  <th scope="row" className="!font-serif !text-[17.5px] !font-semibold !leading-6">{children}</th>
);
const Words = ({ children }) => <td className="!font-serif !text-[17px] !leading-6 text-ink-muted">{children}</td>;

// formulas: the right side is a formula, not words. wide: more room for long terms.
function Definitions({ rows, formulas = false, wide = false }) {
  return (
    <dl className="mt-3 border-b border-rule">
      {rows.map(([term, text]) => (
        <div
          key={term}
          className={`grid items-baseline gap-4 border-t border-rule py-2.5 ${
            formulas ? "grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" : wide ? "grid-cols-[250px_minmax(0,1fr)]" : "grid-cols-[130px_minmax(0,1fr)]"
          }`}
        >
          <dt className="text-[17.5px] font-semibold leading-6">{term}</dt>
          <dd className={formulas ? "font-mono text-[14.5px] font-medium leading-6" : "text-[17.5px] leading-[25px] text-ink-muted"}>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

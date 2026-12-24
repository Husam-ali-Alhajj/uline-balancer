import { durationNumber, formatDuration, num, pct } from "./format.js";

// Two runs side by side (pages/ComparePage.jsx). Every row is { label, a, b, differs, change }: a and b are the texts of
// the two runs, change is how much more the second has ("+1", "-6.4 points"), from the numbers as they are shown.
// a or b is null when that side has no result.

const signed = (value, digits) => {
  const x = Number(value.toFixed(digits));
  return x === 0 ? "" : `${x > 0 ? "+" : "\u2212"}${Math.abs(x)}`;
};

function row(label, values, text, change) {
  const [a, b] = values.map((v) => (v === undefined ? null : text(v)));
  const differs = a !== null && b !== null && a !== b;
  return { label, a, b, differs, change: differs && change && values.every(Number.isFinite) ? change(...values) : "" };
}

const count = (label, values) => row(label, values, num, (a, b) => signed(b - a, 2));
const share = (label, values) => row(label, values, pct, (a, b) => `${signed(Number((b * 100).toFixed(1)) - Number((a * 100).toFixed(1)), 1)} points`);
const time = (label, values, unit) =>
  row(label, values, (v) => formatDuration(v, unit), (a, b) => `${signed(durationNumber(b, unit) - durationNumber(a, unit), 2)} ${unit}`);

// sides: [{ model, input } or null, the same].
export function compareRuns(sides, unit) {
  const of = (read) => sides.map((side) => (side ? read(side) : undefined));
  const metric = (key) => of(({ model }) => model.metrics[key]);
  const setting = (key) => of(({ input }) => input?.[key] ?? null);
  return {
    operators: count("Operators", of(({ model }) => model.operators.length)),
    efficiency: share("Efficiency", metric("efficiency")),
    results: [
      time("Cycle time", of(({ model }) => model.cycleTime), unit),
      share("Balance delay", metric("balance_delay")),
      time("Total idle time", metric("total_idle_time"), unit),
      time("Smoothness index", metric("smoothness_index"), unit),
      share("Gap to minimum", metric("gap_to_minimum")),
      count("Workstations", of(({ model }) => model.workstations)),
    ],
    inputs: [
      count("Production per day", setting("production_per_day")),
      time("Working time per day", setting("working_time_per_day"), "min"), // the line settings are always in minutes
      time("Breaks and stops", of(({ input }) => input?.break_time_per_day ?? 0), "min"),
      row("Workers", setting("workers"), (v) => (v === null ? "not set" : num(v)), (a, b) => signed(b - a, 0)),
      count("Tasks", of(({ model }) => model.taskCount)),
      time("Total work", of(({ model }) => model.totalWork), unit),
      ...advanced(sides),
    ],
    tasks: taskRows(sides, unit),
  };
}

// The advanced settings: only the ones that differ.
const ADVANCED = {
  population_size: "Population size",
  max_generations: "Generations",
  crossover_rate: "Crossover rate",
  mutation_rate: "Mutation rate",
  elitism_count: "Elitism",
  tournament_size: "Tournament size",
  stagnation_limit: "Stagnation limit",
  seed: "Random seed",
};
function advanced(sides) {
  const settings = sides.map((side) => side?.input?.ga_settings);
  if (!settings.every(Boolean)) return [];
  return Object.entries(ADVANCED)
    .map(([key, label]) => row(label, settings.map((s) => s[key] ?? null), (v) => (v === null ? "not set" : num(v))))
    .filter((r) => r.differs);
}

// The tasks that are not the same in both runs: another time, other predecessors, or in one run only.
function taskRows(sides, unit) {
  const lists = sides.map((side) => side?.input?.tasks);
  if (!lists.every(Boolean)) return [];
  const [first, second] = lists.map((tasks) => new Map(tasks.map((t) => [t.name, t])));
  const text = (task) => {
    if (!task) return "not in this run";
    const before = [...(task.predecessors ?? [])].sort();
    return `${formatDuration(task.time, unit)}, ${before.length ? `after ${before.join(", ")}` : "no predecessors"}`;
  };
  return [...new Set([...first.keys(), ...second.keys()])]
    .map((name) => row(`Task ${name}`, [first.get(name) ?? null, second.get(name) ?? null], text))
    .filter((r) => r.differs);
}

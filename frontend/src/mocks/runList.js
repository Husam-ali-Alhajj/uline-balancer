// The mock History: 14 saved runs (one failed), newest first, as GET /runs returns them
// (contracts/examples/run_list.json). Each succeeded id opens one of the five saved fixtures, so every row has a
// real result page. Dates are relative to now, so "Today", "Yesterday", this year and last year all show.
const fixtureRuns = Object.values(import.meta.glob("./fixtures/*.json", { eager: true, import: "default" }));
const byTitle = Object.fromEntries(fixtureRuns.map((run) => [run.title, run]));

const SIX = byTitle["Six-task example"];
const S1 = byTitle["S1_n20"];
const FIVE = byTitle["S1_n20 at 1000 min (5 operators)"];
const MANY = byTitle["S2_n20 (tight)"];
const ONE = byTitle["One-operator line"];

// [title, fixture (null: the failed run), days ago, hour, minute]
const ROWS = [
  ["Sample 6-task line", SIX, 0, 10, 42],
  ["Gearbox line", MANY, 1, 9, 15],
  ["Paint shop", S1, 5, 14, 3],
  ["Harness assembly", FIVE, 7, 11, 20],
  ["Engine block", S1, 9, 16, 45],
  ["Wheel assembly", FIVE, 10, 8, 30],
  ["Seat frame", ONE, 11, 13, 5],
  ["Cooler assembly", null, 11, 10, 12],
  ["Door panel", MANY, 14, 15, 50],
  ["Battery pack", SIX, 16, 9, 0],
  ["Mirror housing", S1, 20, 12, 40],
  ["Dashboard frame", FIVE, 25, 17, 25],
  ["Pump assembly", ONE, 40, 10, 10],
  ["Axle line", SIX, 380, 14, 0],
];

const FAILED_TASK_COUNT = 26;
// The failed run's input: a plain chain of tasks T1, T2, ...
const FAILED_INPUT = {
  ...SIX.input,
  title: "Cooler assembly",
  tasks: Array.from({ length: FAILED_TASK_COUNT }, (_, i) => ({ name: `T${i + 1}`, time: 4, predecessors: i ? [`T${i}`] : [] })),
};

function dateAgo(days, hour, minute) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

// run_id -> the full GET /runs/{id} response.
export const savedRuns = new Map();
// A listed run whose detail answers 500, so the Dashboard shows "Some runs could not be loaded".
const BROKEN_TITLE = "Paint shop";
export const brokenRunIds = new Set();

// The list, newest first; DELETE removes from it.
export const runList = ROWS.map(([title, fixture, days, hour, minute], i) => {
  const run_id = `0000b4a1-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
  const created_at = dateAgo(days, hour, minute);
  const finished_at = new Date(Date.parse(created_at) + 20_000).toISOString();
  if (title === BROKEN_TITLE) brokenRunIds.add(run_id);
  if (fixture) {
    savedRuns.set(run_id, { ...fixture, run_id, title, input: { ...fixture.input, title }, created_at, started_at: created_at, finished_at });
  } else {
    savedRuns.set(run_id, {
      run_id,
      title,
      status: "failed",
      created_at,
      started_at: created_at,
      finished_at,
      progress: { generation: 12, max_generations: 500 },
      error: { code: "worker_crashed", message: "The calculation stopped unexpectedly. Please start it again." },
      input: FAILED_INPUT,
      result: null,
    });
  }
  return {
    run_id,
    title,
    status: fixture ? "succeeded" : "failed",
    created_at,
    task_count: fixture ? fixture.result.instance.task_count : FAILED_TASK_COUNT,
    num_stations: fixture ? fixture.result.solution.num_stations : null,
    efficiency: fixture ? fixture.result.metrics.efficiency : null,
  };
});

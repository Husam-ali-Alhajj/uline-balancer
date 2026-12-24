// Pure Dashboard numbers from GET /runs (no run details needed). No React, no fetch.
import { niceTicks } from "./ticks.js";

// "Saved runs": the list length; the backend sends at most 50, so a full list may hold more.
export const LIST_LIMIT = 50;
export const savedRunsLabel = (count) => (count >= LIST_LIMIT ? `${LIST_LIMIT}+` : String(count));

export const CHART_RUNS = 12;
// The runs of the efficiency line: the newest 12 completed ones, oldest first. list: GET /runs, newest first.
export const chartRuns = (list) =>
  list.filter((run) => run.status === "succeeded" && Number.isFinite(run.efficiency)).slice(0, CHART_RUNS).reverse();

// Round axis values in percent around the runs' efficiencies, over at least 10 points and never above 100.
export function efficiencyTicks(runs) {
  const values = runs.map((run) => run.efficiency * 100);
  const high = Math.max(...values);
  const low = Math.min(...values, high - 10, 90);
  return niceTicks(Math.max(0, low), high, 4).filter((t) => t <= 100);
}

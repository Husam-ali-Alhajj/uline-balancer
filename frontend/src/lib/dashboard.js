// Pure Dashboard numbers from the run models (src/lib/runModel.js). No React, no fetch.
// runs: [{ summary, model }] newest first. N = operators used (model.operators.length), N_min = model.minStations.

const efficiency = (run) => run.model.metrics.efficiency;
export const operatorsUsed = (run) => run.model.operators.length;
export const extraOperators = (run) => operatorsUsed(run) - run.model.minStations;

// Efficiency KPIs: average, lowest, highest, and the best run (the newest one on a tie).
export function efficiencyStats(runs) {
  const values = runs.map(efficiency).filter(Number.isFinite);
  if (!values.length) return null;
  const best = runs.reduce((a, b) => (efficiency(b) > efficiency(a) ? b : a));
  return {
    average: values.reduce((sum, v) => sum + v, 0) / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
    best,
  };
}

export const optimalCount = (runs) => runs.filter((run) => extraOperators(run) === 0).length;

// Distance from the minimum: optimal, one extra operator, two or more extra.
export function distanceBuckets(runs) {
  const count = (test) => runs.filter((run) => test(extraOperators(run))).length;
  return [
    { key: "optimal", label: "Optimal, N equals N_min", count: count((d) => d <= 0) },
    { key: "one", label: "One extra operator", count: count((d) => d === 1) },
    { key: "more", label: "Two or more extra operators", count: count((d) => d >= 2) },
  ];
}

// The efficiency axis starts at 80% unless a value is lower; then at the 5% step below the lowest value.
export function efficiencyAxisStart(values) {
  const lowest = Math.min(...values.map((v) => v * 100));
  return lowest >= 80 ? 80 : Math.max(0, Math.floor(lowest / 5) * 5);
}

// "Saved runs": the list length; the backend sends at most 50, so a full list may hold more.
export const LIST_LIMIT = 50;
export const savedRunsLabel = (count) => (count >= LIST_LIMIT ? `${LIST_LIMIT}+` : String(count));

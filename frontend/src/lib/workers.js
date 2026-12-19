// Workers against operators. The backend accepts any workers >= 1 and does not compare it with the operator
// count, so these warnings are the frontend's own; they never block a run.

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// Under the form's Workers field: the entered workers are fewer than the line's minimum operators (/validate).
export function workersFormWarning(workers, minOperators) {
  const entered = Number(workers);
  if (String(workers ?? "").trim() === "" || !Number.isInteger(entered) || entered < 1) return null;
  if (!Number.isFinite(minOperators) || entered >= minOperators) return null;
  return `This line needs at least ${plural(minOperators, "operator", "operators")}, but you entered ${plural(entered, "worker", "workers")}.`;
}

// Under the result's metrics strip: the run had fewer workers than its balance has operators.
export function workersResultWarning(workers, numStations) {
  if (!Number.isFinite(workers?.count) || !Number.isFinite(numStations) || workers.count >= numStations) return null;
  const available = workers.count === 1 ? "1 worker is available" : `${workers.count} workers are available`;
  return `This balance needs ${plural(numStations, "operator", "operators")}, but ${available}.`;
}

// "Baseline 4 operators, balancer 3", or null when the run has no baseline.
export function baselineLine(model) {
  const base = model?.baseline?.num_stations;
  if (!Number.isFinite(base)) return null;
  return `Baseline ${plural(base, "operator", "operators")}, balancer ${model.numStations}`;
}

import { runTitle } from "./format.js";

// The one place that reads the raw result shape (contracts/run_status.schema.json and run_result.schema.json).
// Result screens use toRunModel(run) and never read run.result directly. Pure: no React, no fetch.
// Every time is in minutes, as the backend sends it.

const OPTIONAL_METRICS = ["idle_time_variation", "gap_to_minimum"];
const FULL_EPS = 1e-6; // idle comes rounded to 4 decimals, so a full operator has 0
const present = (value) => value !== null && value !== undefined;

// A succeeded run as the result screens need it, or null when the run has no result yet.
export function toRunModel(run) {
  const result = run?.result;
  if (!result) return null;
  const { instance, solution, metrics, ga } = result;
  const bottlenecks = metrics?.bottleneck_stations ?? [];
  const highIdle = metrics?.high_idle_stations ?? [];

  // One operator per backend station (W1, W2, ...); its tasks split by side, keeping the placement order.
  const operators = (solution?.stations ?? []).map((station) => {
    const tasks = station?.tasks ?? [];
    const side = (name) => tasks.filter((t) => t?.side === name).map((t) => ({ name: t.name, time: t.time }));
    const isFull = Number.isFinite(station.idle) && station.idle <= FULL_EPS;
    return {
      n: station.index,
      label: `W${station.index}`,
      front: side("front"),
      back: side("back"),
      work: station.load,
      idle: station.idle,
      loadPct: station.utilization,
      // The backend's bottleneck is the busiest station (or several). One with no idle time is shown as Full, so
      // Bottleneck is left for a busiest operator below the cycle time.
      isFull,
      isBottleneck: bottlenecks.includes(station.index) && !isFull,
      isHighIdle: highIdle.includes(station.index),
    };
  });

  const modelMetrics = {
    efficiency: metrics?.efficiency,
    balance_delay: metrics?.balance_delay,
    total_idle_time: metrics?.total_idle_time,
    smoothness_index: metrics?.smoothness_index,
    workers: metrics?.workers,
  };
  for (const key of OPTIONAL_METRICS) {
    if (present(metrics?.[key])) modelMetrics[key] = metrics[key];
  }

  return {
    runId: run.run_id,
    title: runTitle(run),
    finishedAt: run.finished_at ?? null,
    taskCount: instance?.task_count,
    cycleTime: instance?.cycle_time,
    minStations: instance?.min_stations,
    totalWork: instance?.total_work_content,
    operators,
    // A workstation is one side of an operator that has tasks (a side with no tasks has no box).
    workstations: operators.reduce((sum, op) => sum + (op.front.length > 0) + (op.back.length > 0), 0),
    metrics: modelMetrics,
    convergence: ga?.convergence ?? [],
    ga: { generationsRun: ga?.generations_run, stopReason: ga?.stop_reason, stagnationLimit: ga?.settings?.stagnation_limit },
    recommendations: result.recommendations ?? [],
    modelVersion: result.model_version ?? null,
    // The backend's operator count and the largest-task-first baseline ({ name, num_stations, efficiency } or null).
    numStations: solution?.num_stations ?? operators.length,
    baseline: result.baseline ?? null,
  };
}

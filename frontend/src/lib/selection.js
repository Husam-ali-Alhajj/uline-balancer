import { formatDuration } from "./format.js";
import { toStations } from "./lineScene.js";

// Selection on the run page: null, { operator: n }, { operator: n, station: "S3" } or { task: name }. It lives in the
// URL (hooks/useSelection.js); the drawing, the load chart, the tasks table and the recommendations read it and call
// onSelect.

const same = (a, b) => a?.operator === b?.operator && a?.station === b?.station && a?.task === b?.task;

// Selecting the selected item again clears the selection.
export const toggle = (current, next) => (same(current, next) ? null : next);

// The operator itself is selected, not one of its stations.
export const isOperator = (selection, n) => selection?.operator === n && selection.station === undefined;

// ?operator=W2, ?station=S3 or ?task=D. A name that this run doesn't have is ignored.
const PARAMS = ["operator", "station", "task"];

export function selectionFromParams(params, model) {
  const { stations } = toStations(model.operators);
  const task = params.get("task");
  if (stations.some((st) => st.tasks.some((t) => t.name === task))) return { task };
  const station = stations.find((st) => st.id === params.get("station"));
  if (station) return { operator: station.n, station: station.id };
  const operator = model.operators.find((op) => op.label === params.get("operator"));
  return operator ? { operator: operator.n } : null;
}

export function selectionToParams(params, selection) {
  const next = new URLSearchParams(params);
  PARAMS.forEach((name) => next.delete(name));
  if (selection?.task !== undefined) next.set("task", selection.task);
  else if (selection?.station !== undefined) next.set("station", selection.station);
  else if (selection) next.set("operator", `W${selection.operator}`);
  return next;
}

// What stays visible: the operator and the names of its tasks; for a task its operator, the task itself and the tasks
// before and after it. null when nothing is selected.
export function keptBy(selection, model, relations) {
  if (!selection) return null;
  const { stations } = toStations(model.operators);
  const { task } = selection;
  if (task === undefined) {
    const own = stations.filter((st) => st.n === selection.operator);
    return { operator: selection.operator, tasks: new Set(own.flatMap((st) => st.tasks.map((t) => t.name))) };
  }
  return {
    operator: stations.find((st) => st.tasks.some((t) => t.name === task))?.n,
    tasks: new Set([task, ...(relations?.predecessors[task] ?? []), ...(relations?.successors[task] ?? [])]),
  };
}

// "Operator W3 selected: 57 min work, 3 min idle, 95% load", or the selected station or task; null when nothing is.
export function selectionText(operators, selection, unit, relations) {
  if (selection?.task !== undefined) {
    const words = (names) => (names?.length ? names.join(", ") : "none");
    const { task } = selection;
    return relations
      ? `Task ${task} selected. Before it: ${words(relations.predecessors[task])}. After it: ${words(relations.successors[task])}.`
      : `Task ${task} selected. This run has no saved input, so the tasks before and after it are not known.`;
  }
  const op = operators.find((o) => o.n === selection?.operator);
  if (!op) return null;
  const load = Math.round((op.loadPct ?? 0) * 100);
  const what = selection.station ? `Workstation ${selection.station} selected, operator ${op.label}` : `Operator ${op.label} selected`;
  return `${what}: ${formatDuration(op.work, unit)} work, ${formatDuration(op.idle, unit)} idle, ${load}% load`;
}

// Enter or Space on a focusable item that is not a native button.
export const onActivateKey = (handler) => (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    event.stopPropagation();
    handler();
  }
};

// Direct predecessors and successors from the tasks of the run's input.
export function taskRelations(requestTasks) {
  if (!Array.isArray(requestTasks)) return null;
  const predecessors = {};
  const successors = {};
  for (const task of requestTasks) {
    predecessors[task.name] = [...(task.predecessors ?? [])];
    successors[task.name] ??= [];
  }
  for (const [name, preds] of Object.entries(predecessors)) {
    for (const p of preds) (successors[p] ??= []).push(name);
  }
  return { predecessors, successors, order: requestTasks.map((task) => task.name) }; // order: as entered
}

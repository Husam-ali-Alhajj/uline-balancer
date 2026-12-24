import { formatDuration } from "./format.js";

// Selection on the run page: null, { operator: n } or { task: name }. RunPage owns the one state; the diagram,
// the operators table and (B.3.4) the load chart read it and call onSelect.

// Clicking the selected item again clears the selection.
export const toggle = (current, next) =>
  (next.operator !== undefined && current?.operator === next.operator) ||
  (next.task !== undefined && current?.task === next.task)
    ? null
    : next;

export const isOperatorSelected = (selection, n) => selection?.operator === n;

// "Operator W3 selected: 57 min work, 3 min idle, 95% load", or the selected task; null when nothing is selected.
export function selectionText(operators, selection, unit) {
  if (selection?.task !== undefined) return `Task ${selection.task} selected`;
  const op = operators.find((o) => o.n === selection?.operator);
  if (!op) return null;
  const load = Math.round((op.loadPct ?? 0) * 100);
  return `Operator ${op.label} selected: ${formatDuration(op.work, unit)} work, ${formatDuration(op.idle, unit)} idle, ${load}% load`;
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

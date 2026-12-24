// Equal warnings as one item (docs/design-v2/DESIGN.md, "AI recommendations"). The backend sends one high-idle warning per
// operator and one long-task warning per task (backend/app/ml/rule_based.py). Two or more of a kind become one item:
// { code, severity, title, message, basis, operators: [{ n, share }] } or { ..., tasks: [{ name, share }] }.
// It stands where the first of them stood. Warnings come first, then the rest, each in the backend's order.
const LONG_TASK = /^Task (.+) takes (\d+)% of the cycle time/;

const GROUPS = {
  HIGH_IDLE_STATION: (items, model) => {
    if (!items.every((r) => Number.isInteger(r.station))) return null;
    const operators = items.map((r) => {
      const op = model.operators.find((o) => o.n === r.station);
      return { n: r.station, share: op ? 1 - op.loadPct : 0 };
    });
    return {
      title: "High idle operators",
      message: `${items.length} operators are idle for more than 20% of the cycle. Consider moving work to them or merging them with a neighbouring operator.`,
      basis: "Based on: idle time per operator",
      operators: operators.sort((a, b) => b.share - a.share || a.n - b.n),
    };
  },
  LONG_TASK: (items) => {
    const found = items.map((r) => LONG_TASK.exec(r.message));
    if (found.some((m) => !m)) return null;
    return {
      title: "Long tasks",
      message: `${items.length} tasks take more than 80% of the cycle time and limit how well the line can be balanced. Consider splitting them.`,
      basis: "Based on: task time, cycle time",
      tasks: found.map(([, name, share]) => ({ name, share: Number(share) / 100 })).sort((a, b) => b.share - a.share),
    };
  },
};

export function groupRecommendations(items, model) {
  const done = new Set();
  const grouped = items.flatMap((item) => {
    if (done.has(item.code)) return [];
    const same = items.filter((r) => r.code === item.code);
    const group = same.length > 1 ? GROUPS[item.code]?.(same, model) : null;
    if (!group) return [item];
    done.add(item.code);
    return [{ code: item.code, severity: item.severity, ...group }];
  });
  const isWarning = (r) => r.severity === "warning";
  return [...grouped.filter(isWarning), ...grouped.filter((r) => !isWarning(r))];
}

// Equal warnings as one item (docs/design-v2/DESIGN.md, "AI recommendations"). The backend sends one high-idle warning per
// operator and one long-task warning per task (backend/app/ml/rule_based.py). Two or more of a kind become one item:
// { code, severity, title, message, basis, operators: [{ n, share }] } or { ..., tasks: [{ name, share }] }.
// It stands where the first of them stood. The what-if advice comes first, then warnings, then the rest, each in the
// backend's order.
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

// Advice checked by re-running the GA (backend/app/services/whatif.py).
// They come in the backend's order, the most impact first.
const WHAT_IF = [
  "WHATIF_TABLE", "SPLIT_TASK", "MOVE_TASK", "BREAK_TIME", "TARGET_OPERATORS", "MAX_PRODUCTION", "RERUN_STRONGER",
  "EXTRA_OPERATORS_EXPLAINED",
];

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
  const rank = (r) => (WHAT_IF.includes(r.code) ? 0 : r.severity === "warning" ? 1 : 2);
  return grouped.sort((a, b) => rank(a) - rank(b));
}

// HIGH_IDLE_STATION -> "High idle station"
const codeToWords = (code) => {
  const words = String(code ?? "").toLowerCase().split("_").filter(Boolean).join(" ");
  return words ? words[0].toUpperCase() + words.slice(1) : "Recommendation";
};

// Titles for the codes of backend/app/services/whatif.py, ml/rule_based.py and ml/main_issue.py (the opt-in model),
// in the UI's words (a backend station is an operator, W#). Any other code falls back to codeToWords.
const TITLES = {
  WHATIF_TABLE: "What if: working time and production",
  SPLIT_TASK: "What if: split a task",
  MOVE_TASK: "Move a task",
  BREAK_TIME: "What if: shorter breaks",
  TARGET_OPERATORS: "What if: one operator fewer",
  MAX_PRODUCTION: "Highest production",
  RERUN_STRONGER: "Run the GA again",
  EXTRA_OPERATORS_EXPLAINED: "Why extra operators are needed",
  MIN_STATIONS_REACHED: "Minimum operators reached",
  ABOVE_MIN_STATIONS: "Above the minimum",
  HIGH_IDLE_STATION: "High idle operator",
  LONG_TASK: "Long task",
  WELL_BALANCED: "Well balanced",
  MAIN_ISSUE_BOTTLENECK: "Main issue: bottleneck",
  MAIN_ISSUE_HIGH_IDLE: "Main issue: high idle",
  MAIN_ISSUE_EXTRA_STATION: "Main issue: extra operator",
  MAIN_ISSUE_NONE: "Main issue: none",
};

export const recommendationTitle = (code) => TITLES[code] ?? codeToWords(code);

// Who wrote them: the trained model (model_version "main-issue-...") or the fixed rules.
export function recommendationSource(modelVersion) {
  const ai = String(modelVersion ?? "").startsWith("main-issue");
  return {
    title: ai ? "AI recommendations" : "Recommendations",
    footer: ai ? "Model recommendations" : null,
  };
}

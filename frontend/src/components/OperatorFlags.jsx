import Tag from "./ui/Tag.jsx";

// The operator flags, in one place for the run page and the PDF report. The run model sets them
// (src/lib/runModel.js): Full = works the whole cycle time; Bottleneck = the busiest operator, below the cycle time.
const FULL_TIP = "Works the whole cycle time, no slack.";

const FLAGS = [
  { key: "isFull", label: "Full", tone: "ink", tip: FULL_TIP },
  { key: "isBottleneck", label: "Bottleneck", tone: "red" },
  { key: "isHighIdle", label: "High idle", tone: "ink" },
];

// Which operators are full, a bottleneck or often idle: "[Full] W1, W2" (under the load chart).
export function LoadLegend({ operators }) {
  return FLAGS.map((flag) => {
    const labels = operators.filter((op) => op[flag.key]).map((op) => op.label);
    if (!labels.length) return null;
    return (
      <span key={flag.key} className="inline-flex items-baseline gap-1.5" data-testid={`legend-${flag.key}`}>
        <Tag tone={flag.tone} title={flag.tip}>{flag.label}</Tag>
        <span className="font-mono">{labels.join(", ")}</span>
      </span>
    );
  });
}

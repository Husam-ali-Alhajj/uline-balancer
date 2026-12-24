import Tag from "./ui/Tag.jsx";

// The operator flags, in one place for the run page and the PDF report. The run model sets them
// (src/lib/runModel.js): Full = works the whole cycle time; Bottleneck = the busiest operator, below the cycle time.
// small: the PDF report's size.
const FULL_TIP = "Works the whole cycle time, no slack.";
const LEGEND_MAX = 8; // operators named per flag in the chart legend

const FLAGS = [
  { key: "isFull", label: "Full", tone: "ink", tip: FULL_TIP },
  { key: "isBottleneck", label: "Bottleneck", tone: "red" },
  { key: "isHighIdle", label: "High idle", tone: "ink" },
];

const Flag = ({ flag, small }) => (
  <Tag tone={flag.tone} small={small} title={flag.tip}>
    {flag.label}
  </Tag>
);

// One operator's flags (the PDF's Operators table).
export function OperatorFlags({ operator, small = false }) {
  return (
    <span className="flex flex-wrap gap-1">
      {FLAGS.filter((flag) => operator[flag.key]).map((flag) => (
        <Flag key={flag.key} flag={flag} small={small} />
      ))}
    </span>
  );
}

// Which operators are full or a bottleneck: "[Full] W1, W2" (the load chart's legend).
// all: every flag with every operator (the result page); otherwise without High idle and at most 8 names (the PDF).
export function LoadLegend({ operators, small = false, all = false }) {
  return FLAGS.filter((flag) => all || flag.key !== "isHighIdle").map((flag) => {
    const labels = operators.filter((op) => op[flag.key]).map((op) => op.label);
    if (!labels.length) return null;
    const more = all ? 0 : labels.length - LEGEND_MAX;
    return (
      <span key={flag.key} className="inline-flex items-baseline gap-1.5" data-testid={`legend-${flag.key}`}>
        <Flag flag={flag} small={small} />
        <span className="font-mono">
          {(all ? labels : labels.slice(0, LEGEND_MAX)).join(", ")}
          {more > 0 && ` and ${more} more`}
        </span>
      </span>
    );
  });
}

// The operator flags, in one place for the run page and the PDF report. The run model sets them
// (src/lib/runModel.js): Full = works the whole cycle time; Bottleneck = the busiest operator, below the cycle time.
const FULL_TIP = "Works the whole cycle time, no slack.";
const LEGEND_MAX = 8; // operators named per flag in the chart legend

const FLAGS = [
  { key: "isFull", label: "Full", className: "bg-[#D3E9E7] text-[#066560]", tip: FULL_TIP },
  { key: "isBottleneck", label: "Bottleneck", className: "bg-[#F6E3E2] text-bad-text" },
  { key: "isHighIdle", label: "High idle", className: "bg-[#F7EBD8] text-warn-text" },
];

function Flag({ flag, small }) {
  return (
    <span
      title={flag.tip}
      className={`inline-block whitespace-nowrap rounded font-semibold ${small ? "px-1.5 text-[11px] leading-[17px]" : "px-2 py-0.5 text-xs"} ${flag.className}`}
    >
      {flag.label}
    </span>
  );
}

// One operator's flags (the Operators table).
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
export function LoadLegend({ operators, small = false }) {
  return FLAGS.filter((flag) => flag.key !== "isHighIdle").map((flag) => {
    const labels = operators.filter((op) => op[flag.key]).map((op) => op.label);
    if (!labels.length) return null;
    const more = labels.length - LEGEND_MAX;
    return (
      <span key={flag.key} className="inline-flex items-baseline gap-1.5" data-testid={`legend-${flag.key}`}>
        <Flag flag={flag} small={small} />
        <span className="font-mono">
          {labels.slice(0, LEGEND_MAX).join(", ")}
          {more > 0 && ` and ${more} more`}
        </span>
      </span>
    );
  });
}

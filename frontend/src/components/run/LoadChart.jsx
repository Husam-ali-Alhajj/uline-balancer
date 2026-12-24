import { formatDuration, inUnit, num } from "../../lib/format.js";
import { isOperator } from "../../lib/selection.js";
import { niceTicks } from "../../lib/ticks.js";
import { LoadLegend } from "../OperatorFlags.jsx";
import Handwriting from "../ui/Handwriting.jsx";
import LoadBar from "../ui/LoadBar.jsx";
import { Section } from "../ui/Section.jsx";

// "Operator load" (docs/design-v2/screens/01 to 03), from the run model: one bar per operator, dark is work, hatched is
// idle, the dashed red line is the cycle time. A bar selects its operator; the others fade (selection, kept: RunPage).
// Above 12 operators: three columns, with the load only.
export const LOAD_COLUMNS_FROM = 13;

export default function LoadChart({ model, unit, selection, kept, onSelect, small }) {
  const { operators, cycleTime } = model;
  const wide = operators.length >= LOAD_COLUMNS_FROM;
  const words = unit === "s" ? "Seconds" : "Minutes";
  const bar = (op, text, className, style) => (
    <Bar
      key={op.n}
      op={op}
      unit={unit}
      text={text}
      faded={Boolean(kept) && kept.operator !== op.n}
      selected={isOperator(selection, op.n)}
      onSelect={onSelect}
      className={className}
      style={style}
    />
  );

  let chart;
  if (wide) {
    const perColumn = Math.ceil(operators.length / 3);
    chart = (
      <div className="grid grid-cols-3 gap-10">
        {[0, 1, 2].map((c) => (
          <div key={c}>
            {operators.slice(c * perColumn, (c + 1) * perColumn).map((op) => bar(op, load(op), "h-[30px]", { "--name": "42px", "--text": "46px" }))}
          </div>
        ))}
      </div>
    );
  } else {
    const texts = operators.map((op) => `${formatDuration(op.work, unit)}, ${load(op)}`);
    const columns = { "--name": "44px", "--text": `${Math.ceil(Math.max(...texts.map((t) => t.length)) * 8.45) + 13}px` };
    const max = inUnit(cycleTime, unit);
    chart = (
      <div className="relative mt-11" style={columns}>
        <div className="absolute -top-2.5 bottom-0 left-[var(--name)] right-[var(--text)]" aria-hidden="true">
          <Handwriting className="absolute -top-8 right-0 translate-x-1/2">cycle limit</Handwriting>
        </div>
        <div className="relative">
          {operators.map((op, i) => bar(op, texts[i], small ? "h-12" : "h-9"))}
          <div className="pointer-events-none absolute -bottom-1 -top-2.5 right-[calc(var(--text)-1px)] border-l-2 border-dashed border-pencil" aria-hidden="true" />
        </div>
        {small && (
          <div className="relative ml-[var(--name)] mr-[var(--text)] mt-2 h-5 font-mono text-[13px] font-medium text-ink-muted" aria-hidden="true">
            {niceTicks(0, max, 4).filter((t) => t <= max * 1.001).map((t) => (
              <span key={t} className="absolute -translate-x-1/2" style={{ left: `${(t / max) * 100}%` }}>{num(t)}</span>
            ))}
          </div>
        )}
      </div>
    );
  }
  return (
    <Section
      title="Operator load"
      note={wide ? `A full bar is the ${formatDuration(cycleTime, unit)} cycle. Hatched is idle time.` : `${words} per operator. Hatched is idle time.`}
      data-testid="load-chart"
    >
      {chart}
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[14px] empty:hidden" data-testid="load-legend">
        <LoadLegend operators={operators} />
      </div>
    </Section>
  );
}

const load = (op) => `${Math.round((op.loadPct ?? 0) * 100)}%`;

function Bar({ op, unit, text, faded, selected, onSelect, className, style }) {
  const words = `${formatDuration(op.work, unit)} work, ${formatDuration(op.idle, unit)} idle, ${load(op)} load`;
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`Operator ${op.label}, ${words}`}
      title={words}
      onClick={() => onSelect({ operator: op.n })}
      className={`line-part grid w-full grid-cols-[var(--name)_minmax(0,1fr)_var(--text)] items-center rounded text-left font-mono text-[14px] font-medium ${faded ? "line-dim" : ""} ${className}`}
      style={style}
      data-bar={op.label}
    >
      <span className="text-[15px] font-bold">{op.label}</span>
      <LoadBar share={op.loadPct} className={className === "h-12" ? "h-[22px]" : "h-5"} />
      <span className={`num whitespace-nowrap ${style ? "text-right" : "pl-3"}`}>{text}</span>
    </button>
  );
}

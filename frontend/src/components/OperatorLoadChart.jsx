import { cloneElement } from "react";
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDuration, inUnit, num } from "../lib/format.js";
import { LoadLegend } from "./OperatorFlags.jsx";

// "Operator load" from docs/design/Result.dc.html, fed from the run model (src/lib/runModel.js).
// One bar per operator: work solid, idle hatched on top up to the cycle time. Joined to the page selection:
// clicking a bar (or its label) selects that operator; with a selection the other bars fade, as on the board.
const TEAL = "#087E78";
const STEEL = "#526574";
const TEXT = "#19272F";
const TEXT2 = "#5C6B74";
const BORDER = "#DCE3E5";
const MONO = "'IBM Plex Mono',ui-monospace,Menlo,monospace";
const FONT = "'IBM Plex Sans',system-ui,sans-serif";
const FADED = 0.38;

const pctOf = (loadPct) => Math.round((loadPct ?? 0) * 100);

// Round ticks from 0 up to the cycle time: steps of 1, 2 or 5 x 10^n, about 4 of them.
function ticksUpTo(max) {
  if (!(max > 0)) return [0];
  const raw = max / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw);
  const ticks = [];
  for (let t = 0; t <= max + 1e-9; t += step) ticks.push(Number(t.toFixed(6)));
  return ticks;
}

// unit: "min" or "s", how times are shown.
// height: the chart's height in px. bare: the chart alone, without the card and its title (the Dashboard's
// Latest run card uses it small). reportWidth: the PDF report's form (ReportPage): the chart alone at this fixed
// width (the same on screen and on paper), with full labels, no tooltip and nothing to click.
export default function OperatorLoadChart({ model, selection, onSelect, unit = "min", height = 300, bare = false, reportWidth = 0 }) {
  const report = reportWidth > 0;
  // Drawn in the unit it is shown in, so the axis has round ticks in seconds too.
  const cycleTime = inUnit(model.cycleTime, unit);
  const data = model.operators.map((op) => ({
    n: op.n,
    label: op.label,
    work: inUnit(op.work, unit),
    idle: inUnit(Math.max(0, op.idle), unit),
    workText: formatDuration(op.work, unit),
    idleText: formatDuration(Math.max(0, op.idle), unit),
    loadPct: op.loadPct,
  }));
  const selected = selection?.operator;
  const opacity = (n) => (selected === undefined || selected === n ? 1 : FADED);
  const select = (n) => !report && n !== undefined && onSelect?.({ operator: n });

  // The report sizes the chart itself, so it is drawn on the first render and does not follow the print width.
  const Frame = report ? ({ children }) => cloneElement(children, { width: reportWidth, height }) : ResponsiveContainer;

  const chart = (
      <div
        className={bare || report ? "" : "px-3 pb-2"}
        style={{ height }}
        data-testid={bare || report ? "load-chart" : undefined}
      >
        <Frame width="100%" height="100%">
          <BarChart data={data} margin={{ top: 26, right: 8, bottom: 4, left: 0 }} barCategoryGap="30%">
            <defs>
              <pattern id="load-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" fill="#E9EFF0" />
                <line x1="0" y1="0" x2="0" y2="6" stroke="#B3C4CB" strokeWidth="2.5" />
              </pattern>
            </defs>
            <YAxis
              domain={[0, cycleTime]}
              ticks={ticksUpTo(cycleTime)}
              tickFormatter={num}
              width={44}
              axisLine={false}
              tickLine={false}
              tick={{ fontFamily: MONO, fontSize: 11.5, fill: TEXT2 }}
            />
            <XAxis
              dataKey="label"
              interval={bare ? "preserveStartEnd" : 0}
              minTickGap={6}
              height={bare ? 22 : 38}
              axisLine={{ stroke: BORDER }}
              tickLine={false}
              tick={<BarLabel data={data} selected={selected} onSelect={report ? undefined : select} small={bare} />}
            />
            {!report && <Tooltip cursor={{ fill: "#F5F8F8" }} content={<LoadTooltip />} isAnimationActive={false} />}
            <Bar
              dataKey="work"
              stackId="load"
              fill={TEAL}
              isAnimationActive={false}
              cursor={report ? undefined : "pointer"}
              onClick={(entry) => select(entry?.payload?.n ?? entry?.n)}
            >
              {data.map((d) => (
                <Cell key={d.n} fillOpacity={opacity(d.n)} data-bar={d.label} />
              ))}
            </Bar>
            <Bar
              dataKey="idle"
              stackId="load"
              fill="url(#load-hatch)"
              isAnimationActive={false}
              cursor={report ? undefined : "pointer"}
              onClick={(entry) => select(entry?.payload?.n ?? entry?.n)}
            >
              {data.map((d) => (
                <Cell key={d.n} fillOpacity={opacity(d.n)} />
              ))}
            </Bar>
            <ReferenceLine
              y={cycleTime}
              stroke={STEEL}
              strokeWidth={1.5}
              strokeDasharray="5 4"
              ifOverflow="extendDomain"
              label={{
                value: `Cycle time ${formatDuration(model.cycleTime, unit)}`,
                position: "insideTopRight",
                offset: 6,
                fill: STEEL,
                fontFamily: FONT,
                fontSize: 11.5,
                dy: -18,
              }}
            />
          </BarChart>
        </Frame>
      </div>
  );
  if (bare || report) return chart;
  return (
    <section className="min-w-0 card rounded-lg border border-border bg-white" data-testid="load-chart">
      <div className="flex items-baseline justify-between gap-3 px-5 pb-2.5 pt-4">
        <h2 className="whitespace-nowrap text-sm font-semibold">Operator load</h2>
        <span className="text-right text-[13.5px] text-text-2">{unit === "s" ? "Seconds" : "Minutes"} per operator, against the cycle time</span>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 px-5 pb-1.5 text-[13.5px] text-text-2" data-testid="load-legend">
        <LoadLegend operators={model.operators} />
      </div>
      {chart}
    </section>
  );
}

// W# and load % under each bar; clicking it selects the operator too. small: W# only (load % in the tooltip).
function BarLabel({ x, y, payload, index, data, selected, onSelect, small }) {
  const d = data.find((item) => item.label === payload?.value) ?? data[index]; // ticks may be skipped (small)
  if (!d) return null;
  return (
    <g transform={`translate(${x},${y})`} cursor={onSelect ? "pointer" : undefined} onClick={() => onSelect?.(d.n)}>
      <text y={12} textAnchor="middle" fontFamily={MONO} fontSize={12} fill={TEXT} fontWeight={selected === d.n ? 600 : 400}>
        {payload.value}
      </text>
      {!small && (
        <text y={27} textAnchor="middle" fontFamily={MONO} fontSize={11} fill={TEXT2}>
          {pctOf(d.loadPct)}%
        </text>
      )}
    </g>
  );
}

function LoadTooltip({ active, payload }) {
  const d = active ? payload?.[0]?.payload : null;
  if (!d) return null;
  const rows = [
    ["Work", d.workText],
    ["Idle", d.idleText],
    ["Load", `${pctOf(d.loadPct)}%`],
  ];
  return (
    <div className="rounded bg-navy px-3 py-2 text-[12.5px] shadow-popover" data-testid="load-tooltip">
      <div className="mb-0.5 font-mono font-semibold text-white">Operator {d.label}</div>
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-5 leading-[18px]">
          <span className="text-[#C3D0DA]">{label}</span>
          <span className="font-mono text-white">{value}</span>
        </div>
      ))}
    </div>
  );
}

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { efficiencyAxisStart } from "../../lib/dashboard.js";
import { pct } from "../../lib/format.js";
import { runLabel } from "../history/RunRow.jsx";
import Card from "./Card.jsx";

// "Efficiency per run" (docs/design/Main.dc.html): the loaded runs, oldest on the left, the newest point larger.
// The axis starts at 80% unless a value is lower; the subtitle states the real start.
const TEAL = "#087E78";
const TEXT2 = "#5C6B74";
const BORDER = "#DCE3E5";
const MONO = "'IBM Plex Mono',ui-monospace,Menlo,monospace";
const tick = { fontFamily: MONO, fontSize: 11.5, fill: TEXT2 };

// "Today" or "Dec 14" under each point.
function shortDay(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return "Today";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function EfficiencyChart({ runs }) {
  const data = [...runs].reverse().map((run) => ({
    id: run.summary.run_id,
    day: shortDay(run.summary.created_at),
    title: runLabel(run.summary),
    value: run.model.metrics.efficiency * 100,
  }));
  const start = efficiencyAxisStart(data.map((d) => d.value / 100));
  const step = 100 - start <= 30 ? 5 : 10; // round ticks: 80, 85, ... 100
  const ticks = [];
  for (let t = start; t <= 100; t += step) ticks.push(t);
  const n = data.length;

  return (
    <Card title="Efficiency per run" note={`Last ${n} ${n === 1 ? "run" : "runs"}. Axis starts at ${start}%.`} testId="efficiency-chart">
      <div className="px-3 pb-3" style={{ height: 240 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 14, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={BORDER} vertical={false} />
            <YAxis
              domain={[start, 100]}
              ticks={ticks}
              tickFormatter={(v) => `${v}%`}
              tick={tick}
              tickLine={false}
              axisLine={false}
              width={46}
              allowDataOverflow
            />
            <XAxis dataKey="id" tickFormatter={(id) => data.find((d) => d.id === id)?.day ?? ""} tick={tick} tickLine={false} axisLine={{ stroke: BORDER }} minTickGap={18} />
            <Tooltip isAnimationActive={false} content={<PointTooltip />} cursor={{ stroke: BORDER }} />
            <Line
              dataKey="value"
              stroke={TEAL}
              strokeWidth={2}
              isAnimationActive={false}
              dot={({ key, ...props }) => <Dot key={key ?? props.index} {...props} last={props.index === n - 1} />}
              activeDot={{ r: 5, fill: TEAL, stroke: TEAL }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function Dot({ cx, cy, last }) {
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
  return <circle cx={cx} cy={cy} r={last ? 5 : 3.5} fill={last ? TEAL : "#fff"} stroke={TEAL} strokeWidth={1.75} />;
}

function PointTooltip({ active, payload }) {
  const d = active ? payload?.[0]?.payload : null;
  if (!d) return null;
  return (
    <div className="rounded bg-navy px-3 py-2 shadow-popover" data-testid="efficiency-tooltip">
      <div className="font-mono text-sm font-semibold text-white">{pct(d.value / 100)}</div>
      <div className="text-xs text-[#B7C4CE]">{d.title}</div>
    </div>
  );
}

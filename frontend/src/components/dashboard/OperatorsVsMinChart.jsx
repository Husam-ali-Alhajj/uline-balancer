import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { operatorsUsed } from "../../lib/dashboard.js";
import { runTitle } from "../../lib/format.js";
import Card from "./Card.jsx";

// "Operators used against minimum" (docs/design/Main.dc.html): N_min and the operators used, per run, oldest on the
// left. runs: newest first; numberOf(run): the run's number in the History list, counted from the oldest (#1).
export const OPERATORS_CHART_RUNS = 8;
const TEAL = "#087E78";
const NMIN = "#9FB1BC";
const TEXT = "#19272F";
const TEXT2 = "#5C6B74";
const BORDER = "#DCE3E5";
const MONO = "'IBM Plex Mono',ui-monospace,Menlo,monospace";
const tick = { fontFamily: MONO, fontSize: 11.5, fill: TEXT2 };

export default function OperatorsVsMinChart({ runs, numberOf }) {
  const data = runs
    .slice(0, OPERATORS_CHART_RUNS)
    .reverse()
    .map((run) => ({
      label: `#${numberOf(run)}`,
      title: runTitle(run.summary),
      nMin: run.model.minStations,
      operators: operatorsUsed(run),
    }));

  return (
    <Card title="Operators used against minimum" note={<Legend />} testId="operators-chart">
      <div className="px-3 pb-3" style={{ height: 240 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 18, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="28%">
            <CartesianGrid stroke={BORDER} vertical={false} />
            <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} width={32} />
            <XAxis dataKey="label" interval={0} tick={tick} tickLine={false} axisLine={{ stroke: BORDER }} />
            <Tooltip
              isAnimationActive={false}
              cursor={{ fill: "#F5F8F8" }}
              labelFormatter={(label, payload) => `${label} ${payload?.[0]?.payload?.title ?? ""}`}
              contentStyle={{ borderRadius: 6, borderColor: BORDER, fontSize: 12.5 }}
            />
            <Bar dataKey="nMin" name="Minimum" fill={NMIN} isAnimationActive={false} maxBarSize={18}>
              <LabelList dataKey="nMin" position="top" style={{ fontFamily: MONO, fontSize: 11, fill: TEXT }} />
            </Bar>
            <Bar dataKey="operators" name="Operators" fill={TEAL} isAnimationActive={false} maxBarSize={18}>
              <LabelList dataKey="operators" position="top" style={{ fontFamily: MONO, fontSize: 11, fill: TEXT, fontWeight: 600 }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function Legend() {
  return (
    <span className="inline-flex gap-3.5">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5" style={{ background: NMIN }} />
        Minimum
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5" style={{ background: TEAL }} />
        Operators
      </span>
    </span>
  );
}

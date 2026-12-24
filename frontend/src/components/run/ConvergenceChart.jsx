import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { num } from "../../lib/format.js";
import { Section } from "../ui/Section.jsx";

// GA convergence (ga.convergence via the run model): best and average fitness per generation. Lower is better.
// Shown only when there are points. Colours from docs/design/reference/tokens.txt.
const BEST = "#087E78"; // TEAL
const AVERAGE = "#C38A35"; // WARN: clearly apart from teal; the line is also dashed, so colour is not the only cue
const TEXT2 = "#5C6B74";
const BORDER = "#DCE3E5";
const MONO = "'IBM Plex Mono',ui-monospace,Menlo,monospace";
const axisTick = { fontFamily: MONO, fontSize: 11.5, fill: TEXT2 };
const axisLabel = { fill: TEXT2, fontSize: 12 };

export default function ConvergenceChart({ convergence }) {
  if (!convergence?.length) return null;
  return (
    <Section title="GA convergence" rule note="Best and average fitness per generation, lower is better." data-testid="convergence-chart">
      <div style={{ height: 280 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={convergence} margin={{ top: 8, right: 12, bottom: 18, left: 10 }}>
            <CartesianGrid stroke={BORDER} vertical={false} />
            <XAxis
              dataKey="generation"
              tick={axisTick}
              tickLine={false}
              axisLine={{ stroke: BORDER }}
              minTickGap={16}
              label={{ value: "Generation", position: "insideBottom", offset: -12, ...axisLabel }}
            />
            <YAxis
              domain={["auto", "auto"]}
              tickFormatter={num}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={52}
              label={{ value: "Fitness (lower is better)", angle: -90, position: "insideLeft", offset: -2, dy: 70, ...axisLabel }}
            />
            <Tooltip
              isAnimationActive={false}
              formatter={(value) => num(value)}
              labelFormatter={(g) => `Generation ${g}`}
              contentStyle={{ borderRadius: 6, borderColor: BORDER, fontSize: 12.5 }}
            />
            <Legend verticalAlign="top" align="right" iconType="plainline" wrapperStyle={{ fontSize: 12.5, paddingBottom: 6 }} />
            <Line type="monotone" dataKey="best_fitness" name="Best" stroke={BEST} strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line
              type="monotone"
              dataKey="avg_fitness"
              name="Average"
              stroke={AVERAGE}
              strokeWidth={1.5}
              strokeDasharray="5 3"
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Section>
  );
}

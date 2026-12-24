import { useLayoutEffect, useRef, useState } from "react";
import { markPlayed, wasPlayed } from "../../lib/buildLine.js";
import { num } from "../../lib/format.js";
import { drawLines } from "../../lib/motion.js";
import { niceStep, niceTicks } from "../../lib/ticks.js";
import { Section } from "../ui/Section.jsx";

// GA convergence (docs/design-v2/screens/01 to 03): the best score per generation as a thick dark line, the average as a
// thin grey one, their names at the end of the lines. Lower is better. Shown only when there are points.
// Pointing at the chart shows one generation's values.
// runId: the lines draw themselves the first time they are seen for this run (not in the PDF report, which has none).
const AVERAGE = "#8791A6";
const [LEFT, RIGHT, TOP, BOTTOM] = [50, 526, 14, 226];

export default function ConvergenceChart({ convergence, ga, runId }) {
  const [hover, setHover] = useState(null); // an index of convergence
  const chart = useDrawOnce(runId);
  if (!convergence?.length) return null;

  const scores = convergence.flatMap((p) => [p.best_fitness, p.avg_fitness]).filter(Number.isFinite);
  const [low, high] = [Math.min(...scores), Math.max(...scores)];
  const step = niceStep(high - low || 0.4, 5);
  const ticks = niceTicks(low, Math.max(high, low + step), 5);
  if (low - ticks[0] < step) ticks.unshift(Number((ticks[0] - step).toFixed(9))); // the lines stay clear of the axis
  const last = convergence.length - 1;
  const [first, end] = [convergence[0].generation, convergence[last].generation];
  const x = (g) => LEFT + ((g - first) / (end - first || 1)) * (RIGHT - LEFT);
  const y = (v) => BOTTOM - ((v - ticks[0]) / (ticks.at(-1) - ticks[0])) * (BOTTOM - TOP);
  const path = (key) => convergence.map((p, i) => `${i ? "L" : "M"}${x(p.generation).toFixed(1)} ${y(p[key]).toFixed(1)}`).join("");
  const bestY = y(convergence[last].best_fitness);
  const averageY = Math.min(y(convergence[last].avg_fitness), bestY - 17); // the two names never overlap
  const generations = niceTicks(first, end, 5.5).filter((g) => g >= first && g <= end && Number.isInteger(g));

  const point = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * 620;
    setHover(Math.min(last, Math.max(0, Math.round(((at - LEFT) / (RIGHT - LEFT)) * last))));
  };
  const shown = hover === null ? null : convergence[Math.min(hover, last)];
  return (
    <Section title="GA convergence" note={`Score per generation, lower is better. ${stopText(ga)}`} data-testid="convergence-chart">
      <svg
        ref={chart}
        role="img"
        aria-label="Best and average score in each generation. Lower is better."
        viewBox="0 0 620 272"
        className="block w-full font-mono text-[14px] font-medium"
        fill="var(--ink-muted)"
        onMouseMove={point}
        onMouseLeave={() => setHover(null)}
      >
        <rect width="620" height="272" fill="transparent" />
        {ticks.map((t) => (
          <g key={t}>
            <path d={`M${LEFT} ${y(t)}H${RIGHT}`} stroke="var(--rule)" />
            <text x={LEFT - 10} y={y(t) + 4.5} textAnchor="end">{num(t)}</text>
          </g>
        ))}
        {generations.map((g) => <text key={g} x={x(g)} y="248" textAnchor="middle">{g}</text>)}
        <path data-draw="" pathLength="1" d={path("avg_fitness")} fill="none" stroke={AVERAGE} strokeWidth="1.8" strokeLinejoin="round" />
        <path data-draw="" pathLength="1" d={path("best_fitness")} fill="none" stroke="var(--ink)" strokeWidth="3.2" strokeLinejoin="round" />
        <path d={`M${LEFT} ${BOTTOM}H${RIGHT}`} stroke="var(--ink)" strokeWidth="1.6" />
        <text x={RIGHT + 10} y={averageY + 4.5} fontWeight="600">average</text>
        <text x={RIGHT + 10} y={bestY + 4.5} fontWeight="700" fill="var(--ink)">best</text>
        <text x={(LEFT + RIGHT) / 2} y="268" textAnchor="middle">generation</text>
        {shown && (
          <g data-testid="convergence-point">
            <path d={`M${x(shown.generation)} ${TOP}V${BOTTOM}`} stroke="var(--ink)" strokeDasharray="3 3" />
            <circle cx={x(shown.generation)} cy={y(shown.avg_fitness)} r="4" fill={AVERAGE} />
            <circle cx={x(shown.generation)} cy={y(shown.best_fitness)} r="4.5" fill="var(--ink)" />
            <rect x={RIGHT - 300} y="0" width="300" height="26" rx="6" fill="var(--card)" stroke="var(--ink)" strokeWidth="1.5" />
            <text x={RIGHT - 150} y="17.5" textAnchor="middle" fill="var(--ink)" fontSize="13.5">
              {`${shown.generation}: best ${num(shown.best_fitness)}, average ${num(shown.avg_fitness)}`}
            </text>
          </g>
        )}
      </svg>
    </Section>
  );
}

// Before it is painted the lines are taken away; they draw when most of the chart is on the screen (or at once for a print).
function useDrawOnce(runId) {
  const chart = useRef(null);
  useLayoutEffect(() => {
    const key = `chart ${runId}`;
    if (!runId || !chart.current || wasPlayed(key)) return undefined;
    const lines = drawLines([...chart.current.querySelectorAll("[data-draw]")]);
    const show = () => lines.forEach((line) => line.finish());
    const observer = new IntersectionObserver((entries) => {
      if (!entries.at(-1).isIntersecting) return;
      observer.disconnect();
      markPlayed(key);
      lines.forEach((line) => line.play());
    }, { threshold: 0.6 });
    observer.observe(chart.current);
    window.addEventListener("beforeprint", show);
    return () => {
      observer.disconnect();
      window.removeEventListener("beforeprint", show);
      lines.forEach((line) => line.cancel());
    };
  }, [runId]);
  return chart;
}

// Why the run stopped (ga.stop_reason in run_result.schema.json).
function stopText({ generationsRun, stopReason, stagnationLimit } = {}) {
  if (!Number.isFinite(generationsRun)) return "";
  if (stopReason === "stagnation") {
    const why = stagnationLimit > 1 ? `${stagnationLimit} in a row were no better` : "it no longer got better";
    return `It stopped after ${generationsRun}, because ${why}.`;
  }
  if (stopReason === "time_limit") return `It stopped after ${generationsRun}, at the time limit.`;
  return generationsRun === 1 ? "It ran 1 generation, the limit." : `It ran all ${generationsRun} generations.`;
}

import { useLayoutEffect, useState } from "react";
import { LANDED_MS } from "../lib/buildLine.js";

// Counts the leading number of a formatted value ("95.8%", "31") up from 0 while the line is built.
// build: hooks/useBuild.js; it counts each time this grows. The final value keeps its place, so nothing moves.
export default function CountUp({ value, build = 0 }) {
  const [progress, setProgress] = useState(1);

  useLayoutEffect(() => {
    if (!build) return undefined;
    setProgress(0);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, (now - start) / LANDED_MS));
      setProgress(1 - (1 - t) ** 3); // ease-out
      if (t < 1) frame = requestAnimationFrame(step);
    });
    const done = setTimeout(() => setProgress(1), LANDED_MS + 300); // no frames in a hidden tab: still ends right
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(done);
    };
  }, [build]);

  const text = String(value);
  const match = progress < 1 ? /^(\d+(?:\.(\d+))?)(.*)$/s.exec(text) : null;
  if (!match) return text;
  return (
    <span className="relative inline-block">
      <span className="opacity-0">{text}</span>
      <span className="absolute left-0 top-0" aria-hidden="true">
        {(Number(match[1]) * progress).toFixed(match[2]?.length ?? 0) + match[3]}
      </span>
    </span>
  );
}

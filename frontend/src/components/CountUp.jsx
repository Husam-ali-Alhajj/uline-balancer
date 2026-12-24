import { useEffect, useState } from "react";

const DURATION_MS = 250;
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Counts the leading number of a formatted value up from 0, once, when it first shows: "95.8%", "8 of 10", "7 min".
// Later changes show at once. Anything that does not start with a number ("–") is shown as it is.
export default function CountUp({ value }) {
  const [progress, setProgress] = useState(() => (still() ? 1 : 0));

  useEffect(() => {
    if (still()) return undefined;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, (now - start) / DURATION_MS));
      setProgress(1 - (1 - t) ** 3); // ease-out
      if (t < 1) frame = requestAnimationFrame(step);
    });
    const done = setTimeout(() => setProgress(1), DURATION_MS * 2); // no frames in a hidden tab: still ends right
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(done);
    };
  }, []);

  const text = String(value);
  const match = progress < 1 ? /^(\d+(?:\.(\d+))?)(.*)$/s.exec(text) : null;
  if (!match) return text;
  return (Number(match[1]) * progress).toFixed(match[2]?.length ?? 0) + match[3];
}

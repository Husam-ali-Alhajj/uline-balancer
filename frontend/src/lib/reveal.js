import { reducedMotion } from "./buildLine.js";

// Scrolling to what was selected in another part of the result page.
export const scrollBehavior = () => (reducedMotion() ? "auto" : "smooth");

const GAP = 12;

// Where the selection is in the drawing, the load chart and the tasks table: { top, bottom } on the screen.
function places({ operator, tasks }, task) {
  const all = (selector) => [...document.querySelectorAll(selector)];
  const rows = task !== undefined ? [task] : [...tasks];
  return [
    all(task !== undefined ? `[data-task="${CSS.escape(task)}"]` : `[data-operator-group="W${operator}"]`),
    all(`[data-bar="W${operator}"]`),
    rows.flatMap((name) => all(`[data-task-row="${CSS.escape(name)}"]`)),
  ]
    .filter((elements) => elements.length)
    .map((elements) => {
      const rects = elements.map((el) => el.getBoundingClientRect());
      return { top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)) };
    });
}

// The page is often too long to show all three at once: it moves as little as needed to show as many as possible.
// kept: keptBy() (src/lib/selection.js).
export function revealSelection(kept, task) {
  const header = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
  const [low, high] = [header + GAP, window.innerHeight - GAP];
  const targets = places(kept, task);
  const furthest = document.documentElement.scrollHeight - window.innerHeight;
  const moves = [0, ...targets.flatMap((t) => [t.top - low, t.bottom - high])].map((by) =>
    Math.min(Math.max(by, -window.scrollY), furthest - window.scrollY),
  );
  const seen = (by) => targets.filter((t) => t.top - by >= low - 1 && t.bottom - by <= high + 1).length;
  const best = moves.reduce((a, b) => (seen(b) > seen(a) || (seen(b) === seen(a) && Math.abs(b) < Math.abs(a)) ? b : a));
  if (Math.abs(best) > 1) window.scrollBy({ top: best, behavior: scrollBehavior() });
}

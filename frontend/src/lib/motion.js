// The small movements of docs/design-v2/MOTION.md that are started from code. Its table is the whole list: nothing else on a
// page moves. The rest is in src/index.css (fading, pencil lines, button press) and lib/buildLine.js (Build the line).
export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const ARRIVE = "cubic-bezier(.2,.8,.2,1)"; // --ease-out in styles/tokens.css
const PANEL_MS = 320;
const TAB_MS = 180;
const CHART_MS = 900;
const STEP_MS = 260;

const play = (el, frames, options) => (!el || reducedMotion() ? null : el.animate(frames, { easing: ARRIVE, ...options }));

// A box or panel opens: it grows from what was clicked. origin: where that is, as a transform-origin. -> the animation
export const grow = (el, origin = "0 0", from = 0.85) =>
  play(el, [
    { transform: `scale(${from})`, transformOrigin: origin, opacity: 0 },
    { transform: "none", transformOrigin: origin, opacity: 1 },
  ], { duration: PANEL_MS });

// The new tab rises and joins the paper.
export const raiseTab = (el) => play(el, [{ transform: "translateY(4px)" }, { transform: "none" }], { duration: TAB_MS });

// White operators step onto the empty floor, one by one. within: the time for all of them to start.
export const stepIn = (els, within) =>
  els.map((el, i) =>
    play(el, [{ transform: "translate(-14px,-7px)", opacity: 0 }, { transform: "none", opacity: 1 }], {
      duration: STEP_MS,
      delay: (i * within) / els.length,
      fill: "backwards",
    }),
  );

// Chart lines (pathLength 1) draw from left to right. Paused at the start: they are not there until play().
export const drawLines = (paths) =>
  paths.map((path) => {
    const drawing = play(path, [{ strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDasharray: 1, strokeDashoffset: 0 }], { duration: CHART_MS, easing: "ease-out", fill: "backwards" });
    drawing?.pause();
    return drawing;
  }).filter(Boolean);

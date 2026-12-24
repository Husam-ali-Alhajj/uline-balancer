// "Build the line" on the result page (docs/design-v2/MOTION.md): stacks drop onto the conveyor in the order a part meets
// them, operators step in, the load bars fill, the marker is drawn and the seal lands. BUILD_MS for a line of any size.
// Parts name themselves with data-build; data-at is their place in the order (components/line/LineScene.jsx).
// Animations end on the element's own style (no last keyframe for opacity), so a selection made meanwhile shows.
export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const BUILD_MS = 2000;
export const LANDED_MS = 1700; // the last stack stands; then the seal
const DROP_MS = 420;
const STEP_MS = 260;
const BAR_MS = 520;
const BARS_MS = 1400;
const MARKER_MS = 500;

// -> a function that stops it (everything is then in its final state).
export function playBuild(root) {
  const all = (name) => [...root.querySelectorAll(`[data-build="${name}"]`)];
  const running = [];
  const run = (el, frames, duration, delay, easing = "ease-out") =>
    running.push(el.animate(frames, { duration, delay, easing, fill: "backwards" }));

  const stacks = all("stack");
  const gap = stacks.length > 1 ? (LANDED_MS - DROP_MS) / (stacks.length - 1) : 0;
  const start = (el) => Number(el.dataset.at) * gap;
  for (const el of stacks) {
    run(el, [{ transform: "translateY(-90px)" }, { transform: "none" }], DROP_MS, start(el), "cubic-bezier(.3,1.35,.5,1)");
    run(el, [{ opacity: 0 }, {}], DROP_MS / 4, start(el));
  }
  for (const el of all("operator")) {
    run(el, [{ transform: "translate(-14px,-7px)", opacity: 0 }, { transform: "none" }], STEP_MS, start(el) + DROP_MS / 2);
  }
  for (const el of all("box")) run(el, [{ opacity: 0 }, {}], STEP_MS, start(el) + DROP_MS / 2);
  for (const el of all("reach")) run(el, [{ opacity: 0 }, {}], 240, LANDED_MS - 200);

  const bars = all("bar");
  const barGap = Math.min(45, (BARS_MS - BAR_MS) / Math.max(1, bars.length - 1));
  bars.forEach((el, i) => run(el, [{ transform: "scaleX(0)" }, { transform: "none" }], BAR_MS, i * barGap, "cubic-bezier(.2,.8,.2,1)"));

  for (const el of all("marker")) run(el, [{ transform: "scaleX(0)" }, { transform: "none" }], MARKER_MS, BUILD_MS - MARKER_MS);
  for (const el of all("seal")) {
    run(el, [{ opacity: 0 }, {}], (BUILD_MS - LANDED_MS) / 2, LANDED_MS);
    run(
      el,
      [{ transform: "rotate(-10deg) scale(1.9)" }, { transform: "rotate(-3deg) scale(.96)", offset: 0.7 }, { transform: "rotate(-4deg)" }],
      BUILD_MS - LANDED_MS,
      LANDED_MS,
      "ease-in",
    );
  }
  return () => running.forEach((animation) => animation.cancel());
}

// The runs whose line was already built in this tab. Without storage: until the page is reloaded.
const KEY = "uline.builtRuns";
const KEPT = 200;
let built = null;

function builtRuns() {
  if (built) return built;
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY));
    built = Array.isArray(stored) ? stored : [];
  } catch {
    built = [];
  }
  return built;
}

// true the first time a run is asked for.
export function isFirstBuild(runId) {
  if (builtRuns().includes(runId)) return false;
  built = [...built, runId].slice(-KEPT);
  try {
    sessionStorage.setItem(KEY, JSON.stringify(built));
  } catch {
    // Storage is blocked or full: remembered until a reload.
  }
  return true;
}

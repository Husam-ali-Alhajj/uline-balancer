import { hatchPath } from "./hatch.js";

// From the running page to the result (docs/design-v2/MOTION.md, "Done"): the empty floor stays on the screen and takes the
// size and place of the result's floor while the first stack drops. Both floors have the same shapes in the same order
// (lib/lineScene.js, ground), so every corner moves from its old place to its new one.
// Marks: data-floor, the corners of a shape; data-entrance, where "Parts in" and "Parts out" belong; data-waiting, the white
// operators of the empty floor; data-floor-detail, what only the result's floor has.
const GLIDE_MS = 350;
const SLOWEST_FRAME_MS = 25;
const EASING = "cubic-bezier(.33,0,.67,1)";

const place = (svg) => {
  const { left, top } = svg.getBoundingClientRect();
  return [left + window.scrollX, top + window.scrollY];
};

// The empty floor as it is on the page now. It is read when the result is there, so the drawing may be gone by then.
export const rememberFloor = (svg) => ({ svg, at: place(svg) });

const cornersOf = (el) => el.dataset.floor.split(" ").map((p) => p.split(",").map(Number));

// svg: the upper svg of the result's drawing; the floor is in the one under it. -> a function that ends it.
export function glideFloor(svg, { svg: old, at }) {
  const drawing = svg.parentElement;
  const [x, y] = place(svg);
  const move = [at[0] - x, at[1] - y]; // from the old drawing to this one
  const shapes = [...drawing.querySelectorAll("[data-floor]")];
  const before = [...old.querySelectorAll("[data-floor]")];
  if (!shapes.length || shapes.length !== before.length) return () => {};

  const group = shapes[0].getCTM(); // the drawing is moved inside its svg
  const shift = [move[0] - group.e, move[1] - group.f];
  const parts = shapes.map((el, i) => ({
    el,
    name: el.tagName === "polygon" ? "points" : "d",
    from: cornersOf(before[i]).map(([a, b]) => [a + shift[0], b + shift[1]]),
    to: cornersOf(el),
    written: null,
  }));
  const draw = (t) => {
    for (const part of parts) {
      const { el, name, from, to, written } = part;
      if (written !== null && el.getAttribute(name) !== written) continue; // drawn again meanwhile (a new window size)
      const now = to.map(([a, b], i) => [from[i][0] + (a - from[i][0]) * t, from[i][1] + (b - from[i][1]) * t]);
      el.setAttribute(name, name === "points" ? now.map((p) => p.join(",")).join(" ") : hatchPath(now, 7));
      part.written = el.getAttribute(name);
    }
  };

  const running = [];
  const run = (el, frames, delay = 0, duration = GLIDE_MS) =>
    running.push(el.animate(frames, { duration, delay, easing: EASING, fill: "backwards" }));
  for (const el of drawing.querySelectorAll("[data-entrance]")) {
    const [name, a, b] = el.dataset.entrance.split(",");
    const [, c, d] = old.querySelector(`[data-entrance^="${name},"]`).dataset.entrance.split(",");
    run(el, [{ transform: `translate(${c - a + move[0]}px,${d - b + move[1]}px)` }, { transform: "none" }]);
  }
  for (const el of drawing.querySelectorAll("[data-floor-detail]")) run(el, [{ opacity: 0 }, {}], GLIDE_MS - 100, 200);

  // The white operators leave; the real ones step in with their stacks.
  const waiting = document.createElementNS("http://www.w3.org/2000/svg", "g");
  waiting.setAttribute("aria-hidden", "true");
  waiting.setAttribute("transform", `translate(${move})`);
  waiting.append(...[...old.querySelectorAll("[data-waiting]")].map((el) => el.cloneNode(true)));
  svg.append(waiting);
  waiting.animate([{ opacity: 1 }, { opacity: 0 }], { duration: GLIDE_MS, fill: "forwards" });

  let [last, passed] = [null, 0];
  let frame;
  const step = (now) => {
    passed += Math.min(now - (last ?? now), SLOWEST_FRAME_MS); // a slow frame makes it longer, not a leap
    last = now;
    const t = Math.min(1, passed / GLIDE_MS);
    draw(t * t * (3 - 2 * t)); // the same as EASING
    if (t < 1) frame = requestAnimationFrame(step);
    else waiting.remove();
  };
  draw(0); // before it is painted
  frame = requestAnimationFrame(step);
  return () => {
    cancelAnimationFrame(frame);
    draw(1);
    waiting.remove();
    running.forEach((animation) => animation.cancel());
  };
}

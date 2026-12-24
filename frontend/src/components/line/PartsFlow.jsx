import { memo, useEffect, useRef } from "react";
import { CARD, INK } from "../../lib/lineScene.js";

// "Run the line" (docs/design-v2/MOTION.md): small parts ride the conveyor from "Parts in" to "Parts out". They lie between
// the svg of the floor and the svg of the stacks, so they pass behind the stacks. Each part is its own layer, so
// the drawing is not painted again in every frame. One part leaves in every cycle, and a cycle takes CYCLE_S here.
// The parts stand still while the tab is hidden or the drawing is off the screen, and go on from there.
export const CYCLE_S = 4;
const SPACING = 248; // about 62 px per second
const FADE = 40; // px, at both ends

export default memo(function PartsFlow({ path, unit, dx, dy }) {
  const layer = useRef(null);
  const lengths = path.slice(1).map(([x, y], i) => Math.hypot(x - path[i][0], y - path[i][1]));
  const total = lengths.reduce((a, b) => a + b, 0);
  const count = Math.max(3, Math.round(total / SPACING));

  useEffect(() => {
    let along = 0;
    const stops = path.map(([x, y], i) => {
      along += i ? lengths[i - 1] : 0;
      return { transform: `translate(${x}px,${y}px)`, offset: Math.min(1, along / total) };
    });
    const ends = [{ opacity: 0 }, { opacity: 1, offset: FADE / total }, { opacity: 1, offset: 1 - FADE / total }, { opacity: 0 }];
    const duration = count * CYCLE_S * 1000;
    const moves = [...layer.current.children].flatMap((el, i) =>
      [stops, ends].map((frames) => el.animate(frames, { duration, iterations: Infinity, delay: -i * CYCLE_S * 1000 })),
    );
    let onScreen = true;
    const update = () => moves.forEach((move) => (onScreen && !document.hidden ? move.play() : move.pause()));
    const observer = new IntersectionObserver((entries) => {
      onScreen = entries.at(-1).isIntersecting;
      update();
    });
    observer.observe(layer.current.parentElement);
    document.addEventListener("visibilitychange", update);
    update();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      moves.forEach((move) => move.cancel());
    };
    // The lengths and the count come from the path.
  }, [path]);

  const u = unit * 0.26;
  return (
    <div ref={layer} aria-hidden="true" className="pointer-events-none absolute motion-reduce:hidden" style={{ left: dx, top: dy }} data-testid="parts">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="absolute left-0 top-0 will-change-transform">
          <svg width={2 * u + 4} height={3 * u + 4} viewBox={`${-u - 2} ${-u * 1.5 - 2} ${2 * u + 4} ${3 * u + 4}`} className="absolute" style={{ left: -u - 2, top: -u * 1.5 - 2 }}>
            <path d={`M0 ${-u * 1.5}l${u} ${u / 2}l${-u} ${u / 2}l${-u} ${-u / 2}z`} fill={CARD} />
            <path d={`M${-u} ${-u}l${u} ${u / 2}v${u}l${-u} ${-u / 2}z`} fill="var(--marker)" />
            <path d={`M${u} ${-u}l${-u} ${u / 2}v${u}l${u} ${-u / 2}z`} fill={INK} />
            <path d={`M0 ${-u * 1.5}l${u} ${u / 2}v${u}l${-u} ${u / 2}l${-u} ${-u / 2}v${-u}z`} fill="none" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
        </div>
      ))}
    </div>
  );
});

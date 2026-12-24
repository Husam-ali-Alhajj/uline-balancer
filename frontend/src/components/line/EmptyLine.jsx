import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { rememberFloor } from "../../lib/glideFloor.js";
import { emptyScene } from "../../lib/lineScene.js";
import { Entrances, OperatorFigure, Shape } from "./LineScene.jsx";

// The line while its run is in progress: an empty conveyor, and white operators that come in as the run goes on, up to
// the line's minimum (docs/design-v2/screens/05-running). count: that minimum; shown: how many stand there now.
// floor: a ref that gets this floor, so the result can start on it (lib/glideFloor.js).
export default function EmptyLine({ count = 0, shown = 0, floor }) {
  const box = useRef(null);
  const svg = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setWidth(Math.min(900, box.current.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const scene = useMemo(() => (width ? emptyScene({ width, count, shown }) : null), [width, count, shown]);

  // After every render: the page around it may have moved.
  useLayoutEffect(() => {
    if (floor && svg.current) floor.current = rememberFloor(svg.current);
  });

  return (
    <div ref={box} data-testid="empty-line" data-operators={shown}>
      {scene && (
        <svg ref={svg} role="img" aria-label="An empty U-shaped line, waiting for its result" width={width} height={scene.height} className="block">
          {[...scene.floor, ...scene.belt].map((s, i) => <Shape key={i} shape={s} floor />)}
          {scene.objects.map((o) => <g key={o.operator} data-waiting=""><OperatorFigure operator={o} /></g>)}
          <Entrances scene={scene} width={width} />
        </svg>
      )}
    </div>
  );
}

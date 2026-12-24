import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { emptyScene } from "../../lib/lineScene.js";
import { BeltPattern, Entrances, OperatorFigure, Shape } from "./LineScene.jsx";

// The line while its run is in progress: an empty conveyor, and white operators that come in as the run goes on, up to
// the line's minimum (docs/design-v2/screens/05-running). count: that minimum; shown: how many stand there now.
export default function EmptyLine({ count = 0, shown = 0 }) {
  const box = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setWidth(Math.min(900, box.current.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const scene = useMemo(() => (width ? emptyScene({ width, count, shown }) : null), [width, count, shown]);

  return (
    <div ref={box} data-testid="empty-line" data-operators={shown}>
      {scene && (
        <svg role="img" aria-label="An empty U-shaped line, waiting for its result" width={width} height={scene.height} className="block">
          <defs>
            <BeltPattern />
          </defs>
          {[...scene.floor, ...scene.belt].map((s, i) => <Shape key={i} shape={s} />)}
          {scene.objects.map((o) => <OperatorFigure key={o.operator} operator={o} />)}
          <Entrances scene={scene} width={width} />
        </svg>
      )}
    </div>
  );
}

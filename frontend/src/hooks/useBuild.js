import { useCallback, useEffect, useRef, useState } from "react";
import { isFirstBuild, playBuild, reducedMotion } from "../lib/buildLine.js";

// "Build the line": once for a run the first time its result opens in this tab, and again with replay.
// root: a ref for the element around the result. onDrawn: call it when the drawing is on the page, before it is painted.
// build: 0, then one more for each time it plays (the numbers count up with it: CountUp).
export function useBuild(runId) {
  const root = useRef(null);
  const stop = useRef(null);
  const [build, setBuild] = useState(0);
  const replay = useCallback(() => {
    stop.current?.();
    if (reducedMotion()) return;
    stop.current = playBuild(root.current);
    setBuild((n) => n + 1);
  }, []);
  const onDrawn = useCallback(() => {
    if (isFirstBuild(runId)) replay();
  }, [runId, replay]);
  useEffect(() => () => stop.current?.(), []);
  return { root, build, onDrawn, replay };
}

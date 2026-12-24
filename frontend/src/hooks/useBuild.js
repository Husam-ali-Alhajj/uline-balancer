import { useCallback, useEffect, useRef, useState } from "react";
import { BUILD_MS, markPlayed, playBuild, wasPlayed } from "../lib/buildLine.js";
import { glideFloor } from "../lib/glideFloor.js";
import { reducedMotion } from "../lib/motion.js";

// "Build the line": once for a run the first time its result opens in this tab, and again with replay.
// floor: a ref with the empty floor of the running page (rememberFloor), when the run ended on this page; the first build
// starts on it. root: a ref for the element around the result. onDrawn: call it when the drawing is on the page, before it
// is painted. building: true while it plays. build: 0, then one more for each time it plays (the numbers count up with it: CountUp).
export function useBuild(runId, floor) {
  const root = useRef(null);
  const stop = useRef(null);
  const [build, setBuild] = useState(0);
  const [building, setBuilding] = useState(false);
  const play = useCallback((from) => {
    stop.current?.();
    if (reducedMotion()) return;
    const stops = [playBuild(root.current)];
    if (from) stops.push(glideFloor(root.current.querySelector("[data-testid=line-scene] svg[data-mode]"), from));
    setBuilding(true);
    const timer = setTimeout(() => setBuilding(false), BUILD_MS);
    stops.push(() => clearTimeout(timer));
    stop.current = () => stops.forEach((end) => end());
    setBuild((n) => n + 1);
  }, []);
  const replay = useCallback(() => play(), [play]);
  const onDrawn = useCallback(() => {
    const from = floor.current;
    floor.current = null;
    if (wasPlayed(runId)) return;
    markPlayed(runId);
    play(from);
  }, [runId, play, floor]);
  useEffect(() => () => stop.current?.(), []);
  return { root, build, building, onDrawn, replay };
}

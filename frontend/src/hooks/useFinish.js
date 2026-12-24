import { useEffect, useState } from "react";
import { reducedMotion } from "../lib/buildLine.js";

// A run that ends while its page is open: true for a moment, so the progress bar is seen full before the result comes.
const FULL_BAR_MS = 280;

export function useFinish(runId, inProgress, succeeded) {
  const [watched, setWatched] = useState(null); // the run that was seen in progress here
  const finishing = succeeded && watched === runId && !reducedMotion();
  useEffect(() => {
    if (inProgress) setWatched(runId);
  }, [inProgress, runId]);
  useEffect(() => {
    if (!finishing) return undefined;
    const timer = setTimeout(() => setWatched(null), FULL_BAR_MS);
    return () => clearTimeout(timer);
  }, [finishing]);
  return finishing;
}

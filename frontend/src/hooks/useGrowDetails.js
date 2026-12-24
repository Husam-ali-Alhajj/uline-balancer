import { useCallback } from "react";
import { grow } from "../lib/motion.js";

// For the <summary> of a <details>: its content (panel, a ref) grows from there when a click or Enter opens it.
// The browser opens it right after the click, so this waits for the next frame.
export function useGrowDetails(panel) {
  return useCallback(
    (event) => {
      if (!event.currentTarget.parentElement.open) requestAnimationFrame(() => grow(panel.current));
    },
    [panel],
  );
}

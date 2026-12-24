import { useLayoutEffect, useRef } from "react";
import { grow } from "../../lib/motion.js";

// Something that a click has just opened: it grows from the button (docs/design-v2/MOTION.md, "Open a box or panel").
// origin: where the button is, seen from this box ("right top"). In an svg (as="g"): a point of the drawing.
export default function Grow({ as: Tag = "div", origin, from, children, ...rest }) {
  const box = useRef(null);
  useLayoutEffect(() => {
    const growing = grow(box.current, origin, from);
    return () => growing?.cancel();
    // Only when it opens.
  }, []);
  return <Tag ref={box} {...rest}>{children}</Tag>;
}

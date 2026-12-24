import { useLayoutEffect, useRef, useState } from "react";

// The measured width of an element, for a drawing whose text keeps its size. -> [ref, width] (0 before it is measured)
export function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setWidth(Math.floor(ref.current.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

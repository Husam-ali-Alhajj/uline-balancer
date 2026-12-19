import { useEffect, useState } from "react";

// Seconds left until a moment, updated every second; 0 when there is nothing to wait for.
// start(seconds) begins a new wait (for example a 429's Retry-After).
export function useCountdown() {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (until <= Date.now()) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [until]);

  const remaining = Math.max(0, Math.ceil((until - now) / 1000));
  const start = (seconds) => {
    const t = Date.now();
    setNow(t);
    setUntil(t + seconds * 1000);
  };
  return [remaining, start];
}

import { useEffect, useState } from "react";
import { SLOW_AFTER_MS } from "../api/client.js";
import Message from "./ui/Message.jsx";

// The start-up banner ("The server is waking up" in docs/design-v2/screens/06-states), shown while a request has waited over 3 s.
// The counter is the wait so far: the banner appears after SLOW_AFTER_MS, so it starts at 3 s.
export default function WakingBanner() {
  const [shownAt] = useState(() => Date.now());
  const [now, setNow] = useState(shownAt);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const seconds = Math.floor((SLOW_AFTER_MS + now - shownAt) / 1000);
  return (
    <Message title="Starting the balancing engine..." className="mb-6" data-testid="waking">
      After a quiet period this can take more than a minute. Your input is safe.{" "}
      {/* Announced once, not every second. */}
      <span aria-live="off" className="num whitespace-nowrap">
        Waiting for <span data-testid="waking-seconds">{seconds} s</span>.
      </span>
    </Message>
  );
}

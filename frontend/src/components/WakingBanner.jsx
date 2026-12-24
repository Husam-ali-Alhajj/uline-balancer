import { useEffect, useState } from "react";
import { SLOW_AFTER_MS } from "../api/client.js";

// The start-up banner (docs/design/States.dc.html, "Waking up the server"), shown while a request has waited over 3 s.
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
    <div role="status" className="mb-4 rounded border border-[#C7D9E8] bg-[#F2F7FB] px-3.5 py-3">
      <div className="flex items-center gap-3">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="flex-none animate-spin">
          <circle cx="12" cy="12" r="9" stroke="#C7D9E8" strokeWidth="3" />
          <path d="M12 3a9 9 0 0 1 9 9" stroke="#477DAB" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <div className="flex-1">
          <div className="text-sm font-semibold text-[#2F5F8A]">Starting the balancing engine...</div>
          <div className="mt-0.5 text-[14px] text-text-2">
            After a quiet period this can take 30 seconds or more.
          </div>
        </div>
        <span className="num font-mono text-[14px] text-text-2" data-testid="waking-seconds">
          {seconds} s
        </span>
      </div>
    </div>
  );
}

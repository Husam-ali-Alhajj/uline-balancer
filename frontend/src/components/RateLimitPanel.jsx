import { AlertIcon } from "./ui/Icons.jsx";

// "Too many runs (429)" (docs/design-v2/screens/06-states). seconds: the Retry-After countdown.
export default function RateLimitPanel({ seconds }) {
  return (
    <div className="flex gap-3 rounded-box border-[1.5px] border-ink bg-card px-4 py-3 text-ink" data-testid="rate-limit-panel">
      <AlertIcon size={22} />
      <div>
        {/* Only the title is announced; the seconds change every second. */}
        <p role="alert" className="text-[18px] font-semibold leading-[22px]">
          Too many runs
        </p>
        <p className="mt-0.5 text-[16px] leading-[22px] text-ink-muted">
          You can run again in <span className="num font-mono text-[14.5px]">{seconds}</span> s.
        </p>
      </div>
    </div>
  );
}

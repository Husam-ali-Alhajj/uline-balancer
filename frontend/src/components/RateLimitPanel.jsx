// "Too many runs (429)" from docs/design/design/States.dc.html. seconds: the Retry-After countdown.
export default function RateLimitPanel({ seconds }) {
  return (
    <div className="rounded border border-[#E8D6B0] bg-[#FBF6EC] px-3.5 py-3" data-testid="rate-limit-panel">
      <div className="flex gap-2.5">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#C38A35"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="flex-none"
        >
          <path d="M12 4l9 16H3z" />
          <path d="M12 10v4M12 17v.5" />
        </svg>
        <div>
          {/* Only the title is announced; the seconds change every second. */}
          <div role="alert" className="text-sm font-semibold text-[#7A5410]">
            Too many runs
          </div>
          <div className="mt-0.5 text-[13px] text-text-2">
            You can run again in <span className="num font-mono">{seconds}</span> s.
          </div>
        </div>
      </div>
    </div>
  );
}

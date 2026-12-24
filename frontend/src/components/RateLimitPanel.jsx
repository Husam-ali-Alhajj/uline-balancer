import Message from "./ui/Message.jsx";

// "Too many runs" (429 rate_limited; docs/design-v2/screens/06-states). seconds: the Retry-After countdown.
// Announced once: the seconds, which change every second, are not.
export default function RateLimitPanel({ seconds, compact }) {
  return (
    <Message title="Too many runs" compact={compact} data-testid="rate-limit-panel">
      <span aria-live="off">
        You can start another run in <span className="num">{seconds}</span> {seconds === 1 ? "second" : "seconds"}.
      </span>
    </Message>
  );
}

import RateLimitPanel from "../RateLimitPanel.jsx";

// Why the example did not start, under the button that was clicked (source). example: useExampleRun().
export default function ExampleRunStatus({ example, source }) {
  if (example.source !== source) return null;
  if (example.waitSeconds > 0) return <RateLimitPanel seconds={example.waitSeconds} />;
  if (!example.error) return null;
  return (
    <p role="alert" className="text-sm text-bad-text">
      {example.error.message}
    </p>
  );
}

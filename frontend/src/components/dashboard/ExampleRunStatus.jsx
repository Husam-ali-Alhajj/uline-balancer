import StartProblem from "../StartProblem.jsx";

// Why the example did not start, under the button that was clicked (source). example: useExampleRun().
export default function ExampleRunStatus({ example, source }) {
  if (example.source !== source) return null;
  return <StartProblem waitSeconds={example.waitSeconds} error={example.error} compact />;
}

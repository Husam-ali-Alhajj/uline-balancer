import { resolveUnit } from "../../lib/format.js";
import { toRunModel } from "../../lib/runModel.js";
import exampleRun from "../../mocks/fixtures/six_task.json"; // a saved real run, bundled as data (no mock API)
import LineScene from "./LineScene.jsx";

// The six-task example's result as a picture (Dashboard, Method, Sign in).
const model = toRunModel(exampleRun);
const unit = resolveUnit("auto", model.cycleTime);

export default function ExampleLine() {
  return <LineScene model={model} unit={unit} readOnly />;
}

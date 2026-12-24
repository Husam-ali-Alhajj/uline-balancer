import { formatDuration, pct } from "../../lib/format.js";
import CountUp from "../CountUp.jsx";
import MarkerNumber from "../ui/MarkerNumber.jsx";
import { Receipt, ReceiptCount, ReceiptRow } from "../ui/Receipt.jsx";
import Seal from "../ui/Seal.jsx";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// The result in numbers (docs/design-v2/screens/01-result-small), from the run model (src/lib/runModel.js).
// unit: "min" or "s", how times are shown (the smoothness index and idle-time variation are times too).
// build: hooks/useBuild.js, the two big numbers count up with it.
// rows={false}: without the list of metrics (a wide line shows them in the other corner, as ResultRows).
export default function ResultReceipt({ model, unit, rows = true, build }) {
  const { metrics, minStations } = model;
  const operators = model.operators.length;
  return (
    <Receipt title="Result" data-testid="metric-cards">
      <ReceiptCount
        label="Operators"
        value={<CountUp value={operators} build={build} />}
        lines={[
          operators === 1 ? "operator" : "operators",
          `minimum ${minStations ?? "–"}`,
          plural(model.workstations, "workstation"),
        ]}
      />
      <div
        className="flex items-baseline justify-between border-t-[1.5px] border-ink py-[18px] pl-[26px] pr-[18px] font-mono text-[14.5px] font-semibold"
        data-metric="Efficiency"
      >
        <span className="num font-serif">
          <MarkerNumber>
            <CountUp value={pct(metrics.efficiency)} build={build} />
          </MarkerNumber>
        </span>
        efficiency
      </div>
      {rows && <ResultRows model={model} unit={unit} />}
      {Number.isFinite(minStations) && (
        <div className="border-t border-rule pb-[30px] pt-[26px] text-center">
          <ResultSeal operators={operators} minimum={minStations} />
        </div>
      )}
    </Receipt>
  );
}

export function ResultRows({ model, unit }) {
  const { metrics } = model;
  const available = formatDuration(model.operators.length * model.cycleTime, unit);
  return (
    <>
      <ReceiptRow label="Work">
        {formatDuration(model.totalWork, unit)} of {available}
      </ReceiptRow>
      <ReceiptRow label="Balance delay">{pct(metrics.balance_delay)}</ReceiptRow>
      <ReceiptRow label="Total idle time">{formatDuration(metrics.total_idle_time, unit)}</ReceiptRow>
      <ReceiptRow label="Smoothness index">{formatDuration(metrics.smoothness_index, unit)}</ReceiptRow>
      {/* Optional in the contract: in the model only when the result has them. */}
      {"idle_time_variation" in metrics && (
        <ReceiptRow label="Idle-time variation">{formatDuration(metrics.idle_time_variation, unit)}</ReceiptRow>
      )}
      {"gap_to_minimum" in metrics && <ReceiptRow label="Gap to minimum">{pct(metrics.gap_to_minimum)}</ReceiptRow>}
      <WorkersRow workers={metrics.workers} />
    </>
  );
}

// metrics.workers: the count used (the user's Workers value, or the suggestion) and the suggestion (one per operator).
function WorkersRow({ workers }) {
  if (!Number.isFinite(workers?.count)) return null;
  const differs = Number.isFinite(workers.suggested) && workers.suggested !== workers.count;
  return differs ? (
    <ReceiptRow label="Workers available">{`${workers.count} (${workers.suggested} needed)`}</ReceiptRow>
  ) : (
    <ReceiptRow label="Workers">{workers.count}</ReceiptRow>
  );
}

export function ResultSeal({ operators, minimum }) {
  if (operators <= minimum) {
    return (
      <Seal reached title="Minimum reached">
        {plural(operators, "operator")}, {minimum} needed
      </Seal>
    );
  }
  return (
    <Seal title={`${operators - minimum} above minimum`}>
      {plural(operators, "operator")}, minimum {minimum}
    </Seal>
  );
}

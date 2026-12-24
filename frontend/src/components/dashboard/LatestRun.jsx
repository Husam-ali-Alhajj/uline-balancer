import { useRunDetail } from "../../hooks/useRunDetail.js";
import { GENERIC_ERROR } from "../../lib/messages.js";
import { num, pct, resolveUnit, runTitle } from "../../lib/format.js";
import { toRunModel } from "../../lib/runModel.js";
import LineScene from "../line/LineScene.jsx";
import Button from "../ui/Button.jsx";
import MarkerNumber from "../ui/MarkerNumber.jsx";
import Message from "../ui/Message.jsx";
import { Receipt, ReceiptCount } from "../ui/Receipt.jsx";
import { Section } from "../ui/Section.jsx";
import { Loading } from "../ui/States.jsx";

// The newest completed run: the only run whose details the Dashboard loads (its minimum and its drawing).
// -> { model, query }: model is null until it is loaded.
export function useLatestRun(summary) {
  const query = useRunDetail(summary?.run_id);
  return { model: query.data?.status === "succeeded" ? toRunModel(query.data) : null, query };
}

// "Latest run" (docs/design-v2/screens/08-dashboard-signed-in). summary: its row of GET /runs, shown before the details come.
export function LatestReceipt({ summary, latest }) {
  const operators = summary.num_stations;
  const minimum = latest.model?.minStations;
  return (
    <Receipt title="Latest run" data-testid="latest-run">
      <h3 className="break-words px-[18px] pt-[18px] text-[24px] font-semibold leading-7">{runTitle(summary)}</h3>
      <ReceiptCount
        label="Operators"
        value={num(operators)}
        lines={[operators === 1 ? "operator" : "operators", `minimum ${minimum ?? (latest.query.isPending ? "..." : "–")}`]}
      />
      <div className="flex items-baseline justify-between pb-5 pl-[26px] pr-[18px] pt-1 font-mono text-[14.5px] font-semibold" data-metric="Efficiency">
        <span className="num font-serif">
          <MarkerNumber>{pct(summary.efficiency)}</MarkerNumber>
        </span>
        efficiency
      </div>
      <div className="px-[18px] pb-[18px]">
        <Button variant="primary" to={`/runs/${summary.run_id}`} className="w-full">Open result</Button>
      </div>
    </Receipt>
  );
}

// Its line drawing, read-only: Open result has the one to work with.
export function LatestDrawing({ summary, latest }) {
  const { model, query } = latest;
  return (
    <Section title={`Latest run: ${runTitle(summary)}`} rule data-testid="latest-drawing">
      {model ? (
        <LineScene model={model} unit={resolveUnit("auto", model.cycleTime)} readOnly />
      ) : query.isPending ? (
        <Loading>Loading the drawing...</Loading>
      ) : (
        <Message
          tone="error"
          title="Can't load the latest run"
          className="max-w-2xl"
          actions={<Button disabled={query.isFetching} onClick={() => query.refetch()}>{query.isFetching ? "Loading..." : "Try again"}</Button>}
        >
          {query.error?.message ?? GENERIC_ERROR}
        </Message>
      )}
    </Section>
  );
}

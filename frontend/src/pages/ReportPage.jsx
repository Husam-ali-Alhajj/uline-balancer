import { useEffect, useMemo, useRef } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import logo from "../assets/logo/logo-header.svg";
import LineScene from "../components/line/LineScene.jsx";
import { ReportOperators, ReportTasks } from "../components/report/ReportTables.jsx";
import ConvergenceChart from "../components/run/ConvergenceChart.jsx";
import { ResultRows, ResultSeal } from "../components/run/ResultReceipt.jsx";
import ResultRecommendations from "../components/run/ResultRecommendations.jsx";
import Button from "../components/ui/Button.jsx";
import MarkerNumber from "../components/ui/MarkerNumber.jsx";
import { ReceiptRow } from "../components/ui/Receipt.jsx";
import { Section } from "../components/ui/Section.jsx";
import { useRunDetail } from "../hooks/useRunDetail.js";
import { formatDuration, num, pct, resolveUnit, shortId } from "../lib/format.js";
import { isWide, sceneMode } from "../lib/lineScene.js";
import { isMissingRun } from "../lib/messages.js";
import { toRunModel } from "../lib/runModel.js";
import { taskRelations } from "../lib/selection.js";
import { baselineLine } from "../lib/workers.js";
import { useBalanceStore } from "../state/BalanceStore.jsx";

// The PDF report (docs/design-v2/print): /runs/:runId/report, outside the app shell, A4 landscape on white. Page 1: the
// line drawing with the result; then the inputs, recommendations, convergence, operator load and tasks.
// The browser's own print dialog makes the PDF ("Save as PDF"); the print rules are in src/index.css (.report).
// Opened by Export PDF with ?print=1, it prints itself once everything is drawn.

// The space on paper: A4 (297 x 210 mm) minus the margins of @page report = 275 x 191 mm = 1039 x 721 px. Everything is
// laid out at this fixed width, so the screen and the paper show the same.
const CONTENT_W = 1038;
const SIDE_W = 300; // the result next to a small drawing
const DRAWING_H = 620; // what is left of page 1 under its header, less the line of text under the drawing
const PRINT_FONTS = ["600 18px 'Newsreader Variable'", "italic 400 17px 'Newsreader Variable'", "700 27px Caveat"].concat(
  ["500", "600", "700"].map((w) => `${w} 14px 'JetBrains Mono'`),
);

export default function ReportPage() {
  const { runId } = useParams();
  const [params, setParams] = useSearchParams();
  const { data: run, isPending, isError, error } = useRunDetail(runId);
  const { runUnit } = useBalanceStore();
  const model = useMemo(() => (run?.status === "succeeded" ? toRunModel(run) : null), [run]);
  const unit = resolveUnit(runUnit(runId), model?.cycleTime); // as on the run page

  // The tab title is the PDF's default file name.
  useEffect(() => {
    document.title = model ? `${model.title}, U-Line Balancer report` : "U-Line Balancer report";
  }, [model?.title]);

  useAutoPrint(Boolean(model) && params.get("print") === "1", () => setParams({}, { replace: true }));

  let message = null;
  if (isPending) message = "Loading the run...";
  else if (isError && isMissingRun(error)) message = "Run not found. It may have been deleted, or it belongs to another account.";
  else if (isError) message = error?.message ?? "The run could not be loaded.";
  else if (!model) message = "This run has no result, so there is no report.";

  return (
    <div className="report min-h-screen bg-desk py-8 print:min-h-0 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex w-[1122px] items-center justify-between print:hidden">
        <Button variant="quiet" to={`/runs/${runId}`}>← Back to the run</Button>
        {model && <Button variant="primary" onClick={() => window.print()}>Print or save as PDF</Button>}
      </div>
      {message ? (
        <Sheet>
          <p className="text-[18.5px] leading-[27px]">{message}</p>
        </Sheet>
      ) : (
        <Report run={run} model={model} unit={unit} />
      )}
    </div>
  );
}

function Report({ run, model, unit }) {
  const small = sceneMode(model) === "small";
  const wide = isWide(model);
  const relations = useMemo(() => taskRelations(run.input?.tasks), [run]);
  const line = { model, unit };
  const inputs = <Inputs {...line} input={run.input} />;
  const advice = <ResultRecommendations {...line} />;
  const convergence = <ConvergenceChart convergence={model.convergence} ga={model.ga} />;
  const rows = <Rows><ResultRows {...line} /></Rows>;

  return (
    <>
      <Sheet model={model}>
        {wide ? (
          <LineScene
            {...line}
            fixedWidth={CONTENT_W}
            fixedHeight={DRAWING_H}
            corner={<Summary {...line} />}
            foot={<div className="w-[300px]">{rows}</div>}
          />
        ) : (
          <div className="flex items-start justify-between">
            <LineScene {...line} fixedWidth={CONTENT_W - SIDE_W - 28} fixedHeight={DRAWING_H} />
            <div className="flex flex-none flex-col gap-4" style={{ width: SIDE_W }}>
              <Summary {...line} />
              {rows}
              {inputs}
            </div>
          </div>
        )}
      </Sheet>

      <Sheet model={model}>
        <div className="grid grid-cols-2 items-start gap-12">
          {wide ? (
            <>
              <div className="flex flex-col gap-7">
                {inputs}
                {convergence}
              </div>
              {advice}
            </>
          ) : (
            <>
              {advice}
              {convergence}
            </>
          )}
        </div>
        {small && (
          <div className="mt-6 grid grid-cols-2 items-start gap-12">
            <ReportOperators {...line} parts={1} barWidth={130} />
            <ReportTasks {...line} relations={relations} parts={1} />
          </div>
        )}
        {!small && !wide && (
          <div className="mt-6">
            <ReportOperators {...line} parts={2} barWidth={120} />
          </div>
        )}
      </Sheet>

      {wide && (
        <Sheet model={model}>
          <ReportOperators {...line} parts={2} barWidth={120} />
        </Sheet>
      )}
      {!small && (
        <Sheet model={model}>
          <ReportTasks {...line} relations={relations} parts={3} />
        </Sheet>
      )}
    </>
  );
}

// window.print() once, after the fonts are loaded and two frames are drawn (the drawing is
// fitted once its cards are measured). onPrint runs first (it removes ?print=1, so a reload
// does not print again). Safe under StrictMode: a cancelled first run leaves the second one to print.
function useAutoPrint(ready, onPrint) {
  const printed = useRef(false);
  useEffect(() => {
    if (!ready || printed.current) return undefined;
    let cancelled = false;
    Promise.all(PRINT_FONTS.map((font) => document.fonts.load(font)))
      .catch(() => null) // a font that cannot load is not a reason to skip printing
      .then(() => document.fonts.ready)
      // The header logo is an <img>: wait until it is decoded, or the print could miss it.
      .then(() => Promise.all([...document.querySelectorAll(".report img")].map((img) => img.decode().catch(() => null))))
      .then(() =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (cancelled || printed.current) return;
            printed.current = true;
            onPrint();
            window.print();
          }),
        ),
      );
    return () => {
      cancelled = true;
    };
  }, [ready]); // onPrint is read when printing; a new function each render must not restart the wait
}

// "19 Dec 2026", in the user's time zone.
function reportDate(iso) {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// One A4 page on screen, with the logo, the run's title and its date on top. On paper the @page margins replace the
// padding, and each sheet starts on a new page.
function Sheet({ model, children }) {
  return (
    <div className="report-sheet mx-auto mb-8 w-[1122px] bg-paper px-[42px] py-[32px] print:m-0 print:w-auto print:p-0">
      <div style={{ width: CONTENT_W }}>
        {model && <SheetHeader model={model} />}
        {children}
      </div>
    </div>
  );
}

function SheetHeader({ model }) {
  const date = reportDate(model.finishedAt);
  return (
    <header className="mb-4 flex items-center justify-between gap-8 border-b-[1.5px] border-ink pb-2.5">
      <span className="flex flex-none items-center gap-2.5 text-[21px] font-semibold leading-7">
        <img src={logo} alt="" width="26" height="35" />
        U-Line Balancer
      </span>
      <span className="min-w-0 break-words text-right text-[17px] leading-[22px]">
        {model.title}
        {date && `, ${date}`}, run <span className="font-mono text-[14px] font-medium">{shortId(model.runId)}</span>
      </span>
    </header>
  );
}

// The two numbers that matter, and the seal.
function Summary({ model, unit }) {
  const operators = model.operators.length;
  return (
    <div className="w-[300px]" data-testid="report-summary">
      <div className="flex justify-between font-mono text-[13px] font-semibold leading-[19px]">
        <div>
          <span className="block font-serif text-[62px] font-medium leading-[60px]">{operators}</span>
          {operators === 1 ? "operator" : "operators"}
          <br />
          minimum {model.minStations ?? "–"}
        </div>
        <div>
          <span className="block pl-[9px] font-serif"><MarkerNumber>{pct(model.metrics.efficiency)}</MarkerNumber></span>
          efficiency
          <br />
          cycle time {formatDuration(model.cycleTime, unit)}
        </div>
      </div>
      {Number.isFinite(model.minStations) && (
        <div className="pb-2 pt-6 text-center">
          <ResultSeal operators={operators} minimum={model.minStations} />
        </div>
      )}
      {baselineLine(model) && <p className="mt-2 text-center text-[16px] italic leading-5 text-ink-muted" data-testid="baseline-line">{baselineLine(model)}</p>}
    </div>
  );
}

const Rows = ({ children }) => (
  <div className="border-b border-rule [&>div]:min-h-[27px] [&>div]:px-0 [&>div]:text-[13px]">{children}</div>
);

// The line settings, from the run's saved input. They are always in minutes, as in the form; the other times are in the
// run's unit.
function Inputs({ model, unit, input }) {
  const workers = Number.isFinite(input?.workers) ? input.workers : `${model.metrics.workers?.count ?? "–"} (suggested)`;
  return (
    <Section title="Inputs" data-testid="report-inputs">
      <Rows>
        <ReceiptRow label="Working time per day">{formatDuration(input?.working_time_per_day, "min")}</ReceiptRow>
        <ReceiptRow label="Breaks and stops">{formatDuration(input?.break_time_per_day ?? 0, "min")}</ReceiptRow>
        <ReceiptRow label="Production per day">{num(input?.production_per_day)} {input?.production_per_day === 1 ? "unit" : "units"}</ReceiptRow>
        <ReceiptRow label="Workers">{workers}</ReceiptRow>
        <ReceiptRow label="Tasks">{model.taskCount}</ReceiptRow>
        <ReceiptRow label="Total work">{formatDuration(model.totalWork, unit)}</ReceiptRow>
      </Rows>
    </Section>
  );
}

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import MetricCards from "../components/MetricCards.jsx";
import { LoadLegend } from "../components/OperatorFlags.jsx";
import OperatorLoadChart from "../components/OperatorLoadChart.jsx";
import Recommendations from "../components/Recommendations.jsx";
import StationTable from "../components/StationTable.jsx";
import LineScene from "../components/line/LineScene.jsx";
import logoFull from "../assets/logo/logo-full.svg";
import { useRunDetail } from "../hooks/useRunDetail.js";
import { formatDuration, num, resolveUnit, shortId } from "../lib/format.js";
import { isMissingRun } from "../lib/messages.js";
import { toRunModel } from "../lib/runModel.js";
import { baselineLine } from "../lib/workers.js";
import { useBalanceStore } from "../state/BalanceStore.jsx";

// The PDF report (docs/design/Report.dc.html): /runs/:runId/report, outside the app shell. Page 1: header,
// Summary, Inputs and the line drawing; page 2 (Analysis): the load chart, recommendations and the Operators table.
// The browser's own print dialog makes the PDF ("Save as PDF"); the print rules are in src/index.css (.report).
// Opened by Export PDF with ?print=1, it prints itself once everything is drawn.

// The content width on paper: A4 (210 mm) minus the 12.7 mm side margins of @page report = 184.6 mm = 697.7 px.
// The diagram and the chart are drawn at this fixed width, so the screen and the paper show the same layout.
const CONTENT_W = 696;
// The content height of one page: A4 (297 mm) minus the @page top and bottom margins = 271.4 mm = 1025.8 px.
const PAGE_H = 1025;
const FIT_SAFETY_PX = 6;
const CHART_H = 220;
const MONO = "font-mono";
const PRINT_FONTS = ["400", "500", "600"]
  .flatMap((w) => [`${w} 12px 'IBM Plex Sans'`, `${w} 12px 'IBM Plex Mono'`])
  .concat("600 18px 'Newsreader Variable'", "700 27px Caveat"); // the last two: the line drawing

export default function ReportPage() {
  const { runId } = useParams();
  const [params, setParams] = useSearchParams();
  const { data: run, isPending, isError, error } = useRunDetail(runId);
  const { runInputs, runUnit } = useBalanceStore();
  const model = run?.status === "succeeded" ? toRunModel(run) : null;
  const unit = resolveUnit(runUnit(runId), model?.cycleTime); // as on the run page

  // The tab title is the PDF's default file name.
  useEffect(() => {
    document.title = model ? `${model.title}, U-Line Balancer report` : "U-Line Balancer report";
  }, [model?.title]);

  const { sheetRef, diagramRef, maxHeight } = useDiagramFit(model?.runId);
  useAutoPrint(Boolean(model) && params.get("print") === "1", () => setParams({}, { replace: true }));

  let message = null;
  if (isPending) message = "Loading the run...";
  else if (isError && isMissingRun(error)) message = "Run not found. It may have been deleted, or it belongs to another account.";
  else if (isError) message = error?.message ?? "The run could not be loaded.";
  else if (!model) message = "This run has no result, so there is no report.";

  return (
    <div className="report min-h-screen bg-[#CBD5DA] py-8 print:min-h-0 print:bg-white print:py-0">
      <div className="mx-auto mb-3 flex w-[794px] justify-between text-[13px] print:hidden">
        <Link to={`/runs/${runId}`} className="text-text-2 hover:underline">
          ← Back to the run
        </Link>
        {model && (
          <button
            type="button"
            className="inline-flex h-8 items-center rounded border border-[#BFCBD1] bg-white px-3 font-medium"
            onClick={() => window.print()}
          >
            Print or save as PDF
          </button>
        )}
      </div>

      {message ? (
        <Sheet>
          <p className="text-sm text-text-2">{message}</p>
        </Sheet>
      ) : (
        <>
          <Sheet sheetRef={sheetRef}>
            <ReportHeader model={model} />
            <div>
              <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.01em]">{model.title}</h1>
              <p className="mt-[3px] text-[12.5px] text-text-2">
                Type 1 balancing: fewest operators for the given cycle time.
              </p>
            </div>
            <Section title="Summary">
              <MetricCards model={model} unit={unit} report />
              {/* One line under the Summary: the diagram below shrinks to keep page 1 one page. */}
              {baselineLine(model) && (
                <p className="mt-1.5 text-[12px] text-text-2" data-testid="baseline-line">
                  {baselineLine(model)}
                </p>
              )}
            </Section>
            <Section title="Inputs">
              <Inputs model={model} unit={unit} request={runInputs[model.runId]} />
            </Section>
            <Section title="Line layout" avoid>
              <div
                ref={diagramRef}
                className="report-diagram"
                style={maxHeight ? { "--diagram-max-h": `${maxHeight}px` } : undefined}
              >
                <LineScene model={model} unit={unit} fixedWidth={CONTENT_W} />
              </div>
            </Section>
          </Sheet>

          <Sheet analysis>
            <div className="flex items-end justify-between border-b-2 border-navy pb-3">
              <span className="text-[18px] font-semibold">Analysis</span>
              <span className="text-[11.5px] text-text-2">
                {model.title}, run <span className={MONO}>{shortId(model.runId)}</span>
              </span>
            </div>
            <Section title="Operator load against cycle time" avoid>
              <div className="mb-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[11.5px] text-text-2">
                <span>Work</span>
                <span>Idle (hatched)</span>
                <span>Dashed line: cycle time</span>
                <LoadLegend operators={model.operators} small />
              </div>
              <OperatorLoadChart model={model} unit={unit} reportWidth={CONTENT_W} height={CHART_H} />
            </Section>
            {model.recommendations.length > 0 && (
              <Section title="Recommendations">
                <Recommendations items={model.recommendations} modelVersion={model.modelVersion} unit={unit} report />
              </Section>
            )}
            <Section title="Operators">
              <StationTable operators={model.operators} unit={unit} report />
            </Section>
          </Sheet>
        </>
      )}
    </div>
  );
}

// window.print() once, after the fonts are loaded and two frames are drawn (the diagram and the chart have fixed
// sizes and no animation, so the first render is complete). onPrint runs first (it removes ?print=1, so a reload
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

// The diagram fills the rest of page 1, as on the board: its height is capped at what is left of the page under
// its top edge and the legend (the svg keeps its proportions, so a tall diagram is drawn smaller). Measured on
// screen, where the sheet has the paper's content width and its top padding equals the @page top margin.
// Measured again once the fonts are loaded, since they change the height of the text above.
function useDiagramFit(runId) {
  const sheetRef = useRef(null);
  const diagramRef = useRef(null);
  const [maxHeight, setMaxHeight] = useState(null);
  useLayoutEffect(() => {
    if (!runId) return undefined;
    const measure = () => {
      const sheet = sheetRef.current;
      const box = diagramRef.current;
      const svg = box?.querySelector("svg");
      if (!sheet || !svg) return;
      const contentTop = sheet.getBoundingClientRect().top + parseFloat(getComputedStyle(sheet).paddingTop);
      const svgRect = svg.getBoundingClientRect();
      const legend = box.getBoundingClientRect().bottom - svgRect.bottom;
      setMaxHeight(Math.floor(PAGE_H - (svgRect.top - contentTop) - legend - FIT_SAFETY_PX));
    };
    measure();
    let alive = true;
    document.fonts.ready.then(() => alive && measure());
    return () => {
      alive = false;
    };
  }, [runId]);
  return { sheetRef, diagramRef, maxHeight };
}

// "19 Dec 2026", in the user's time zone.
function reportDate(iso) {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// One A4 page on screen. On paper the @page margins replace the padding; analysis starts on a new page.
function Sheet({ analysis = false, sheetRef, children }) {
  return (
    <div
      ref={sheetRef}
      className={`mx-auto mb-8 flex w-[794px] flex-col bg-white px-12 py-11 text-text print:m-0 print:w-auto print:p-0 ${
        analysis ? "report-break gap-4" : "gap-[18px]"
      }`}
    >
      {children}
    </div>
  );
}

function Section({ title, avoid = false, children }) {
  return (
    <section className={avoid ? "report-avoid" : ""}>
      <h2 className="report-heading mb-1.5 border-b border-text pb-[5px] text-[13px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

// From the board: the logo and name on the left, "Balancing report" with the date and run id on the right.
function ReportHeader({ model }) {
  const date = reportDate(model.finishedAt);
  return (
    <div className="flex items-end justify-between border-b-2 border-navy pb-3">
      <div className="flex items-center gap-2">
        <img src={logoFull} alt="U-Line Balancer" className="h-9 w-auto" />
      </div>
      <div className="text-right text-[11.5px] leading-normal text-text-2">
        Balancing report
        <br />
        <span className={MONO}>
          {date ? `${date}, ` : ""}run {shortId(model.runId)}
        </span>
      </div>
    </div>
  );
}

// The line settings from the request this tab stored when it started the run (BalanceStore); otherwise only what
// the result itself holds. The line settings are always in minutes; the other times are in the run's unit.
function Inputs({ model, unit, request }) {
  const workers = Number.isFinite(request?.workers)
    ? String(request.workers)
    : `${model.metrics.workers?.count ?? "–"} (suggested)`;
  const rows = request
    ? [
        ["Working time per day", formatDuration(request.working_time_per_day, "min")],
        ["Break and down time per day", formatDuration(request.break_time_per_day ?? 0, "min")],
        ["Production per day", `${num(request.production_per_day)} units`],
        ["Workers", workers],
        ["Tasks and total work", `${model.taskCount} tasks, ${formatDuration(model.totalWork, unit)}`],
      ]
    : [
        ["Cycle time", formatDuration(model.cycleTime, unit)],
        ["Tasks", String(model.taskCount ?? "–")],
        ["Total work", formatDuration(model.totalWork, unit)],
      ];
  return (
    <div>
      <div className="grid grid-cols-2 gap-x-7">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between border-b border-border py-[5px] text-[12.5px]">
            <span className="text-text-2">{label}</span>
            <span className={MONO}>{value}</span>
          </div>
        ))}
      </div>
      {!request && (
        <p className="mt-1.5 text-[11.5px] text-text-2">Line settings are only available for runs started in this browser.</p>
      )}
    </div>
  );
}

import { isOperatorSelected } from "../lib/selection.js";

// The Recommendations panel (docs/design/Result.dc.html), fed from the run model (src/lib/runModel.js).
// Each item: { code, severity: info|warning, station: index|null, message, triggered_by } (run_result.schema.json).
// The message is shown verbatim; the title comes from recommendationTitle (below). A station gets a W# chip
// that selects that operator (selection: RunPage). Hidden when there are no items.
const WARN = "#C38A35";
const INFO = "#477DAB";

// HIGH_IDLE_STATION -> "High idle station"
export const codeToWords = (code) => {
  const words = String(code ?? "").toLowerCase().split("_").filter(Boolean).join(" ");
  return words ? words[0].toUpperCase() + words.slice(1) : "Recommendation";
};

// Titles for the codes of backend/app/ml/rule_based.py and main_issue.py (the model, ULINE_RECOMMENDER=model),
// in the UI's words (a backend station is an operator, W#). Any other code falls back to codeToWords.
const TITLES = {
  MIN_STATIONS_REACHED: "Minimum operators reached",
  ABOVE_MIN_STATIONS: "Above the minimum",
  HIGH_IDLE_STATION: "High idle operator",
  LONG_TASK: "Long task",
  WELL_BALANCED: "Well balanced",
  MAIN_ISSUE_BOTTLENECK: "Main issue: bottleneck",
  MAIN_ISSUE_HIGH_IDLE: "Main issue: high idle",
  MAIN_ISSUE_EXTRA_STATION: "Main issue: extra operator",
  MAIN_ISSUE_NONE: "Main issue: none",
};

export const recommendationTitle = (code) => TITLES[code] ?? codeToWords(code);

function footerText(modelVersion) {
  if (!modelVersion) return null;
  return modelVersion.startsWith("rule") ? "Rule-based recommendations" : "Model recommendations";
}

// report: the PDF report's form (ReportPage): the list alone, the W# as plain text (nothing to select).
export default function Recommendations({ items, modelVersion, selection, onSelect, report = false }) {
  if (!items?.length) return null;
  const footer = footerText(modelVersion);

  return (
    <section
      className={report ? "min-w-0" : "min-w-0 rounded-lg border border-border bg-white"}
      data-testid="recommendations"
    >
      {!report && (
        <div className="px-4 pb-2 pt-3.5">
          <h2 className="text-sm font-semibold">Recommendations</h2>
        </div>
      )}
      <div className={report ? "" : "px-4 pb-3.5"}>
        <ul>
          {items.map((r, i) => {
            const warning = r.severity === "warning";
            const station = Number.isInteger(r.station) ? r.station : null;
            return (
              // The position is part of the key: several recommendations can share a code with no station.
              <li
                key={`${i}-${r.code}-${station ?? "all"}`}
                className={`flex border-t border-border ${report ? "report-avoid gap-2.5 py-1.5 first:border-t-0" : "gap-3 py-3"}`}
                data-code={r.code}
                data-severity={r.severity}
              >
                {warning ? <WarningIcon /> : <InfoIcon />}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={`${report ? "text-[12.5px]" : "text-sm"} font-semibold`}>{recommendationTitle(r.code)}</span>
                    <span className="sr-only">{warning ? "(warning)" : "(information)"}</span>
                    {station !== null &&
                      (report ? (
                        <span className="rounded border border-[#BFCBD1] px-1.5 font-mono text-xs font-semibold leading-[18px]">
                          W{station}
                        </span>
                      ) : (
                        <OperatorChip n={station} selected={isOperatorSelected(selection, station)} onSelect={onSelect} />
                      ))}
                    {/* In the report the triggering metric sits on the title line, to save a line per item. */}
                    {report && r.triggered_by && (
                      <span className="ml-auto font-mono text-[11px] text-text-2/80">{r.triggered_by}</span>
                    )}
                  </div>
                  <p className={`mt-0.5 leading-normal text-text-2 ${report ? "text-[12px]" : "text-[13.5px]"}`}>{r.message}</p>
                  {!report && r.triggered_by && (
                    <p className="mt-0.5 font-mono text-[11.5px] text-text-2/80" title="The metric that triggered it">
                      {r.triggered_by}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {footer && (
          <div className="border-t border-border pt-2.5 text-[12.5px] text-text-2" data-testid="recommendations-footer">
            {footer}
          </div>
        )}
      </div>
    </section>
  );
}

function OperatorChip({ n, selected, onSelect }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`Select operator W${n}`}
      onClick={() => onSelect?.({ operator: n })}
      className={`rounded border px-1.5 font-mono text-xs font-semibold leading-[18px] ${
        selected ? "border-teal bg-teal text-white" : "border-[#BFCBD1] bg-white text-text hover:border-teal"
      }`}
    >
      W{n}
    </button>
  );
}

// From the board: the warning triangle.
function WarningIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={WARN} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 flex-none">
      <path d="M12 4l9 16H3z" />
      <path d="M12 10v4M12 17v.5" />
    </svg>
  );
}

// From the board: the info circle.
function InfoIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={INFO} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 flex-none">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8v.5" />
    </svg>
  );
}

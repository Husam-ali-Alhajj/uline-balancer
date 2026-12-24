import { isOperatorSelected } from "../../lib/selection.js";
import { triggerText } from "../../lib/triggers.js";
import { recommendationSource, recommendationTitle } from "../Recommendations.jsx";
import { AlertIcon, InfoIcon } from "../ui/Icons.jsx";
import { Section } from "../ui/Section.jsx";

// The result page's recommendations. Each item: { code, severity: info|warning, station: index|null, message,
// triggered_by } (run_result.schema.json). The message is shown verbatim. A station gets a W# button that selects
// that operator (selection: RunPage). Hidden when there are no items.
export default function ResultRecommendations({ items, modelVersion, selection, onSelect, unit }) {
  if (!items.length) return null;
  const source = recommendationSource(modelVersion);
  return (
    <Section title={source.title} rule note={modelVersion && source.footer} data-testid="recommendations">
      <ul className="-mt-3">
        {items.map((r, i) => {
          const warning = r.severity === "warning";
          const station = Number.isInteger(r.station) ? r.station : null;
          const basis = triggerText(r.triggered_by, unit);
          return (
            // The position is part of the key: several recommendations can share a code with no station.
            <li
              key={`${i}-${r.code}-${station ?? "all"}`}
              className="flex gap-3.5 border-b border-rule py-4"
              data-code={r.code}
              data-severity={r.severity}
            >
              {warning ? <AlertIcon /> : <InfoIcon />}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h3 className="text-[19px] font-semibold leading-[26px]">{recommendationTitle(r.code)}</h3>
                  <span className="sr-only">{warning ? "(warning)" : "(information)"}</span>
                  {station !== null && (
                    <OperatorButton n={station} selected={isOperatorSelected(selection, station)} onSelect={onSelect} />
                  )}
                </div>
                <p className="mt-[3px] text-[18px] leading-[26px]">{r.message}</p>
                {basis && <p className="mt-1.5 font-mono text-[13.5px] font-medium leading-5 text-ink-muted">{basis}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function OperatorButton({ n, selected, onSelect }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`Select operator W${n}`}
      onClick={() => onSelect({ operator: n })}
      className={`rounded-md border-[1.5px] border-ink px-[9px] py-[3px] font-mono text-[13.5px] font-semibold leading-5 ${
        selected ? "bg-ink text-paper" : "bg-card hover:bg-floor"
      }`}
    >
      W{n}
    </button>
  );
}

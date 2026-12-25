import { groupRecommendations, recommendationSource, recommendationTitle } from "../../lib/recommendations.js";
import { isOperator } from "../../lib/selection.js";
import { triggerText } from "../../lib/triggers.js";
import { AlertIcon, CheckIcon, InfoIcon } from "../ui/Icons.jsx";
import Button from "../ui/Button.jsx";
import { Section } from "../ui/Section.jsx";
import ExampleRunStatus from "../dashboard/ExampleRunStatus.jsx";
import WhatIfTable from "./WhatIfTable.jsx";

// The result page's recommendations. Each item: { code, severity: info|warning, station: index|null, message,
// triggered_by } (run_result.schema.json); its message is shown verbatim. Equal warnings are one item that lists every
// operator or task they are about (src/lib/recommendations.js). W# selects that operator; what is not about the
// selection fades (selection, kept: RunPage).
// data.rows (optional; only WHATIF_TABLE has it) is drawn as a table.
// advice (hooks/useAdviceRun.js): the buttons that start a run with a recommendation's change.
// Without onSelect and advice (the PDF report) the names are plain labels. Hidden when there are no items.
const GOOD = ["MIN_STATIONS_REACHED", "WELL_BALANCED", "MAIN_ISSUE_NONE"];

export default function ResultRecommendations({ model, selection, kept, onSelect, unit, advice }) {
  const items = groupRecommendations(model.recommendations, model);
  if (!items.length) return null;
  const source = recommendationSource(model.modelVersion);
  return (
    <Section title={source.title} note={model.modelVersion && source.footer} data-testid="recommendations">
      <ul className="-mt-3">
        {items.map((r, i) => {
          const warning = r.severity === "warning";
          const station = Number.isInteger(r.station) ? r.station : null;
          // The what-if table's triggered_by is a sentence for the user: how many re-runs, and what was skipped and why.
          const basis = r.basis ?? (r.code === "WHATIF_TABLE" ? `Based on: ${r.triggered_by}` : triggerText(r.triggered_by, unit));
          const mine = (n) => n === kept?.operator;
          const about = (station !== null && mine(station)) || r.operators?.some(({ n }) => mine(n)) || r.tasks?.some(({ name }) => kept?.tasks.has(name));
          const chip = (key, text, label, next, selected, stays) => (
            <Chip key={key} label={label} selected={selected} faded={Boolean(kept) && about && !stays} onClick={onSelect && (() => onSelect(next))}>{text}</Chip>
          );
          const operator = (n, share) =>
            chip(n, `W${n}${percent(share)}`, `Select operator W${n}`, { operator: n }, isOperator(selection, n), mine(n));
          return (
            // The position is part of the key: several recommendations can share a code with no station.
            <li key={`${i}-${r.code}`} className={`line-part flex break-inside-avoid gap-3.5 border-b border-rule py-4 ${kept && !about ? "line-dim" : ""}`} data-code={r.code} data-severity={r.severity}>
              {warning ? <AlertIcon /> : GOOD.includes(r.code) ? <CheckIcon /> : <InfoIcon />}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h3 className="text-[19px] font-semibold leading-[26px]">{r.title ?? recommendationTitle(r.code)}</h3>
                  <span className="sr-only">{warning ? "(warning)" : "(information)"}</span>
                  {station !== null && operator(station)}
                </div>
                <p className="mt-[3px] text-[18px] leading-[26px]">{r.message}</p>
                {(r.operators || r.tasks) && (
                  <div className="mt-2.5 flex flex-wrap gap-[7px]">
                    {r.operators?.map(({ n, share }) => operator(n, share))}
                    {r.tasks?.map(({ name, share }) =>
                      chip(name, `${name}${percent(share)}`, `Select task ${name}`, { task: name }, selection?.task === name, kept?.tasks.has(name)),
                    )}
                  </div>
                )}
                {r.data?.rows?.length > 0 && <WhatIfTable rows={r.data.rows} unit={unit} {...advice?.table(r)} />}
                {advice?.action(r) && (
                  <Button className="mt-2.5" disabled={advice.disabled} onClick={() => advice.run(r)}>
                    {advice.isStarting(r) ? "Starting..." : advice.action(r).label}
                  </Button>
                )}
                {advice && <div className="mt-3 empty:hidden"><ExampleRunStatus example={advice.status} source={r.code} /></div>}
                {basis && <p className="mt-[7px] font-mono text-[13.5px] font-medium leading-5 text-ink-muted">{basis}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

const percent = (share) => (Number.isFinite(share) ? ` ${Math.round(share * 100)}%` : "");

const CHIP = "rounded-md border-[1.5px] border-ink px-[9px] py-[3px] font-mono text-[13.5px] font-semibold leading-5";

function Chip({ label, selected, faded, onClick, children }) {
  if (!onClick) return <span className={CHIP}>{children}</span>;
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      onClick={onClick}
      className={`line-part ${faded ? "line-dim" : ""} ${CHIP} ${selected ? "bg-ink text-paper" : "bg-card hover:bg-floor"}`}
    >
      {children}
    </button>
  );
}

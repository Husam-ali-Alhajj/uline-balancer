import AdvancedSettings from "./AdvancedSettings.jsx";
import FieldErrors from "./FieldErrors.jsx";
import UnitInput from "./UnitInput.jsx";
import { workersFormWarning } from "../../lib/workers.js";

// The Line settings card: title, the three numbers, Workers and the collapsed advanced GA settings;
// children = the server summary, problems and Run. minOperators: N_min from /validate (Workers placeholder).
// knownMinOperators: the last N_min /validate gave, kept while a new check runs, for the workers warning.
export default function LineSettingsPanel({ form, errors, cycleTimeHint, minOperators, knownMinOperators, onField, children }) {
  return (
    <section className="min-w-0 card rounded-lg border border-border bg-white">
      <div className="px-5 pb-2.5 pt-4">
        <h2 className="text-sm font-semibold">Line settings</h2>
      </div>
      <div className="px-5 pb-4 pt-1">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-[5px]">
            <label htmlFor="title" className="text-[13.5px] font-medium">
              Title <span className="font-normal text-text-2">(optional)</span>
            </label>
            <input
              id="title"
              className={`field${errors.fields.title?.length ? " field-invalid" : ""}`}
              maxLength={100}
              value={form.title}
              onChange={(e) => onField("title", e.target.value)}
            />
            <FieldErrors messages={errors.fields.title} />
          </div>
          <UnitInput
            id="wt"
            label="Working time per day"
            unit="min"
            value={form.working_time_per_day}
            errors={errors.fields.working_time_per_day}
            hint={cycleTimeHint}
            onChange={(v) => onField("working_time_per_day", v)}
          />
          <UnitInput
            id="bt"
            label="Break and down time per day"
            unit="min"
            value={form.break_time_per_day}
            errors={errors.fields.break_time_per_day}
            onChange={(v) => onField("break_time_per_day", v)}
          />
          <UnitInput
            id="pd"
            label="Production per day"
            unit="units"
            step="1"
            value={form.production_per_day}
            errors={errors.fields.production_per_day}
            onChange={(v) => onField("production_per_day", v)}
          />
          {/* Optional: empty sends no workers, so the backend suggests one per operator (decision D3). */}
          <UnitInput
            id="workers"
            label={
              <>
                Workers available <span className="font-normal text-text-2">(optional)</span>
              </>
            }
            unit=""
            step="1"
            placeholder={`= minimum operators${Number.isFinite(minOperators) ? ` (${minOperators})` : ""}`}
            value={form.workers ?? ""}
            errors={errors.fields.workers}
            warning={workersFormWarning(form.workers, knownMinOperators)}
            onChange={(v) => onField("workers", v)}
          />
          <AdvancedSettings form={form} errors={errors} onField={onField} />
        </div>
        {children}
      </div>
    </section>
  );
}

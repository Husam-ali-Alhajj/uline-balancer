import { workersFormWarning } from "../../lib/workers.js";
import { FieldMessages, TextInput } from "../ui/Field.jsx";
import { Receipt } from "../ui/Receipt.jsx";
import AdvancedSettings from "./AdvancedSettings.jsx";
import NumberRow from "./NumberRow.jsx";

// The Line settings box: title, the three numbers, Workers and the collapsed advanced GA settings.
// minOperators: N_min from /validate (Workers placeholder). knownMinOperators: the last N_min /validate gave, kept
// while a new check runs, for the workers warning.
export default function LineSettingsPanel({ form, errors, cycleTimeHint, minOperators, knownMinOperators, onField }) {
  const titleErrors = errors.fields.title;
  const row = (key) => ({ value: form[key], errors: errors.fields[key], onChange: (v) => onField(key, v) });
  return (
    <Receipt title="Line settings">
      <div className="px-[18px] py-3">
        <TextInput
          id="title"
          aria-label="Title"
          placeholder="Title (optional)"
          maxLength={100}
          invalid={titleErrors?.length > 0}
          aria-describedby={titleErrors?.length ? "title-messages" : undefined}
          value={form.title}
          onChange={(e) => onField("title", e.target.value)}
        />
        <FieldMessages id="title-messages" errors={titleErrors} />
      </div>
      <NumberRow id="wt" label="Working time" unit="min" warning={cycleTimeHint} {...row("working_time_per_day")} />
      <NumberRow id="bt" label="Breaks and stops" unit="min" {...row("break_time_per_day")} />
      <NumberRow id="pd" label="Production" unit="units" step="1" {...row("production_per_day")} />
      {/* Optional: empty sends no workers, so the backend suggests one per operator (decision D3). */}
      <NumberRow
        id="workers"
        label="Workers"
        optional
        step="1"
        placeholder={`minimum${Number.isFinite(minOperators) ? ` ${minOperators}` : ""}`}
        warning={workersFormWarning(form.workers, knownMinOperators)}
        {...row("workers")}
      />
      <AdvancedSettings form={form} errors={errors} onField={onField} />
    </Receipt>
  );
}

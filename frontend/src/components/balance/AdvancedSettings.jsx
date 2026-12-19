import { useEffect, useState } from "react";
import UnitInput from "./UnitInput.jsx";

// "Advanced settings", collapsed: GA population size, generations and seed (ga_settings in
// contracts/problem_input.schema.json). Empty means the backend default, so the field is not sent.
// Opens by itself when a field has a value (for example after Edit input) or when the backend reports an error here.
const FIELDS = [
  { key: "population_size", label: "Population size", unit: "", placeholder: "Default (50)" },
  { key: "max_generations", label: "Generations", unit: "max", placeholder: "Default (100)" },
  { key: "seed", label: "Seed", unit: "", placeholder: "Random" },
];

export default function AdvancedSettings({ form, errors, onField }) {
  const hasErrors = FIELDS.some(({ key }) => errors.fields[`ga_settings.${key}`]?.length);
  const filled = FIELDS.some(({ key }) => String(form[key] ?? "").trim() !== "");
  const [open, setOpen] = useState(filled || hasErrors);
  useEffect(() => {
    if (hasErrors) setOpen(true);
  }, [hasErrors]);

  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="group" data-testid="advanced-settings">
      <summary className="cursor-pointer select-none text-[12.5px] font-medium text-text-2 hover:text-text">
        Advanced settings
      </summary>
      <div className="mt-2.5 flex flex-col gap-3">
        {FIELDS.map(({ key, label, unit, placeholder }) => (
          <UnitInput
            key={key}
            id={`ga-${key}`}
            label={label}
            unit={unit}
            step="1"
            placeholder={placeholder}
            value={form[key] ?? ""}
            errors={errors.fields[`ga_settings.${key}`]}
            onChange={(v) => onField(key, v)}
          />
        ))}
      </div>
    </details>
  );
}

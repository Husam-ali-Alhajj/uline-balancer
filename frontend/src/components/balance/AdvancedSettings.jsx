import { useEffect, useRef, useState } from "react";
import { useGrowDetails } from "../../hooks/useGrowDetails.js";
import NumberRow from "./NumberRow.jsx";

// "Advanced settings", collapsed: GA population size, generations and seed (ga_settings in
// contracts/problem_input.schema.json). Empty means the backend default, so the field is not sent.
// Opens by itself when a field has a value (for example after Edit) or when the backend reports an error here.
const FIELDS = [
  { key: "population_size", label: "Population size", placeholder: "default 50" },
  { key: "max_generations", label: "Max generations", placeholder: "default 100" },
  { key: "seed", label: "Seed", placeholder: "random" },
];

export default function AdvancedSettings({ form, errors, onField }) {
  const hasErrors = FIELDS.some(({ key }) => errors.fields[`ga_settings.${key}`]?.length);
  const filled = FIELDS.some(({ key }) => String(form[key] ?? "").trim() !== "");
  const [open, setOpen] = useState(filled || hasErrors);
  const panel = useRef(null);
  const growOnClick = useGrowDetails(panel);
  useEffect(() => {
    if (hasErrors) setOpen(true);
  }, [hasErrors]);

  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="border-t border-rule" data-testid="advanced-settings">
      <summary onClick={growOnClick} className="cursor-pointer select-none px-[18px] py-[15px] font-mono text-[14px] font-semibold leading-[18px]">
        Advanced settings
      </summary>
      <div ref={panel}>
        {FIELDS.map(({ key, label, placeholder }) => (
          <NumberRow
            key={key}
            id={`ga-${key}`}
            label={label}
            step="1"
            placeholder={placeholder}
            value={form[key]}
            errors={errors.fields[`ga_settings.${key}`]}
            onChange={(v) => onField(key, v)}
          />
        ))}
      </div>
    </details>
  );
}

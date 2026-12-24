import FieldErrors from "./FieldErrors.jsx";

// A labelled number field with its unit inside on the right (Line settings on the board).
// warning: shown in amber under the field; it does not mark the field invalid.
export default function UnitInput({ id, label, unit, value, onChange, errors, step = "any", hint, warning, placeholder }) {
  return (
    <div className="flex flex-col gap-[5px]">
      <label htmlFor={id} className="text-[13.5px] font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          className={`field no-spin pr-14 text-right font-mono${errors?.length ? " field-invalid" : ""}`}
          type="number"
          step={step}
          aria-invalid={errors?.length ? true : undefined}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-text-2">
          {unit}
        </span>
      </div>
      <FieldErrors messages={errors} />
      {hint && <FieldErrors messages={[hint]} />}
      {warning && <FieldErrors messages={[warning]} tone="warn" />}
    </div>
  );
}

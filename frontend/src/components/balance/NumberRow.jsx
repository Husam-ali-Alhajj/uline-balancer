import { Field, TextInput } from "../ui/Field.jsx";

// One number in the Line settings box: label on the left, input and unit on the right, messages under them.
export default function NumberRow({ id, label, unit, optional, value, onChange, errors, warning, step = "any", placeholder }) {
  const invalid = errors?.length > 0;
  return (
    <div className="border-t border-rule">
      <Field id={id} label={label} optional={optional} row errors={errors} warning={warning}>
        <TextInput
          id={id}
          type="number"
          step={step}
          unit={unit}
          className={unit ? "!w-[92px]" : "!w-[138px] flex-none"}
          invalid={invalid}
          aria-describedby={invalid || warning ? `${id}-messages` : undefined}
          value={value ?? ""}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      </Field>
    </div>
  );
}

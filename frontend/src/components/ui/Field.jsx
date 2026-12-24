import { AlertIcon } from "./Icons.jsx";

// Inputs (docs/design-v2/screens/04-balance): a label, the control with its unit, and messages under it.
// errors: messages that block (red border too). warning and hint do not. row: the label on the left, as in a receipt.
export function Field({ id, label, optional = false, row = false, errors, warning, hint, children }) {
  return (
    <div className={row ? "px-[18px] py-[7px]" : ""}>
      <div className={row ? "flex min-h-[40px] items-center justify-between gap-2.5" : "flex flex-col gap-1.5"}>
        <label htmlFor={id} className={`font-mono text-[14px] leading-5 ${row ? "font-medium text-ink-muted" : "font-semibold"}`}>
          {label}
          {optional && <span className="font-medium text-ink-muted"> (optional)</span>}
        </label>
        {children}
      </div>
      <FieldMessages id={id && `${id}-messages`} errors={errors} warning={warning} hint={hint} />
    </div>
  );
}

// Icon and words, so the state is not shown by colour alone.
export function FieldMessages({ id, errors, warning, hint }) {
  const messages = [
    ...(errors ?? []).map((text) => ({ text, alert: true, className: "font-semibold text-pencil" })),
    ...(warning ? [{ text: warning, alert: true, className: "text-ink" }] : []),
    ...(hint ? [{ text: hint, className: "text-ink-muted" }] : []),
  ];
  if (!messages.length) return null;
  return (
    <ul id={id} className="mt-1.5 space-y-1 font-serif">
      {messages.map(({ text, alert, className }) => (
        <li key={text} className={`flex items-start gap-1.5 text-[15.5px] leading-5 ${className}`}>
          {alert && <span className="mt-0.5"><AlertIcon size={16} /></span>}
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}

// A text or number input. unit: "min", "s" or "units", shown after it. invalid: the red border.
export function TextInput({ unit, invalid = false, className = "", ...rest }) {
  const number = rest.type === "number";
  const input = (
    <input
      className={`ui-input ${number ? "no-spin text-right" : ""} ${invalid ? "ui-input-invalid" : ""} ${className}`}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
  if (!unit) return input;
  return (
    <span className="flex items-center gap-2">
      {input}
      <span className="w-[38px] flex-none font-mono text-[14px] font-medium text-ink-muted">{unit}</span>
    </span>
  );
}

export function Select({ invalid = false, className = "", children, ...rest }) {
  return (
    <select className={`ui-input ${invalid ? "ui-input-invalid" : ""} ${className}`} aria-invalid={invalid || undefined} {...rest}>
      {children}
    </select>
  );
}

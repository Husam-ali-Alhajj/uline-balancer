import FieldErrors from "./FieldErrors.jsx";

const cellClass = (errors, extra = "") => `cell font-mono ${extra}${errors?.length ? " field-invalid" : ""}`;

// One task: name, time and predecessors, each with its own messages under it.
// Enter in any cell adds a row (onEnter); the new row's name cell takes the focus (autoFocus).
export default function TaskRow({ index, task, unit, cellErrors, onChange, onRemove, onEnter, autoFocus }) {
  const errorsOf = (key) => cellErrors(index, key);
  const hasError = ["name", "time", "predecessors"].some((key) => errorsOf(key)?.length);
  const onKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      onEnter();
    }
  };
  const n = index + 1;

  return (
    <tr className={hasError ? "bg-[#FBF1F0]" : undefined}>
      <td className="text-right align-top">
        <span className="font-mono text-xs leading-[34px] text-text-2">{n}</span>
      </td>
      <td className="align-top">
        <input
          className={cellClass(errorsOf("name"), "w-full font-semibold")}
          aria-label={`Task ${n} name`}
          aria-invalid={errorsOf("name")?.length ? true : undefined}
          autoFocus={autoFocus}
          value={task.name}
          onChange={(e) => onChange("name", e.target.value)}
          onKeyDown={onKeyDown}
        />
        <FieldErrors messages={errorsOf("name")} />
      </td>
      <td className="pr-[22px] text-right align-top">
        <input
          className={cellClass(errorsOf("time"), "no-spin w-[84px] text-right")}
          type="number"
          step="any"
          aria-label={`Task ${n} time in ${unit === "s" ? "seconds" : "minutes"}`}
          placeholder={unit}
          aria-invalid={errorsOf("time")?.length ? true : undefined}
          value={task.time}
          onChange={(e) => onChange("time", e.target.value)}
          onKeyDown={onKeyDown}
        />
        <div className="text-left">
          <FieldErrors messages={errorsOf("time")} />
        </div>
      </td>
      <td className="align-top">
        <input
          className={cellClass(errorsOf("predecessors"), "w-full")}
          aria-label={`Task ${n} predecessors`}
          aria-invalid={errorsOf("predecessors")?.length ? true : undefined}
          placeholder="none"
          value={task.predecessors}
          onChange={(e) => onChange("predecessors", e.target.value)}
          onKeyDown={onKeyDown}
        />
        <FieldErrors messages={errorsOf("predecessors")} />
      </td>
      <td className="text-right align-top">
        <button
          aria-label={`Remove task ${n}`}
          className="mt-[3px] inline-flex h-7 w-7 items-center justify-center rounded text-text-2 hover:bg-surf2"
          onClick={onRemove}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </td>
    </tr>
  );
}

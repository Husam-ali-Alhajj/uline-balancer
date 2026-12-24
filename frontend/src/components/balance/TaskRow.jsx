import { FieldMessages, TextInput } from "../ui/Field.jsx";

// One task: name, time and predecessors, each with its own messages under it.
// Enter in any cell adds a row (onEnter); the new row's name cell takes the focus (autoFocus).
export default function TaskRow({ index, task, unit, cellErrors, onChange, onRemove, onEnter, autoFocus }) {
  const n = index + 1;
  const onKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      onEnter();
    }
  };
  // One cell's input and its messages.
  const cell = (key, props) => {
    const errors = cellErrors(index, key);
    const messagesId = `task-${n}-${key}-messages`;
    return (
      <>
        <TextInput
          value={task[key]}
          invalid={errors?.length > 0}
          aria-describedby={errors?.length ? messagesId : undefined}
          onChange={(e) => onChange(key, e.target.value)}
          onKeyDown={onKeyDown}
          {...props}
        />
        <FieldMessages id={messagesId} errors={errors} />
      </>
    );
  };

  return (
    <tr data-task-input={n}>
      <td className="font-mono leading-10 text-ink-muted">{n}</td>
      <td>{cell("name", { "aria-label": `Task ${n} name`, autoFocus })}</td>
      <td>
        {cell("time", {
          type: "number",
          step: "any",
          unit,
          className: "!w-[100px]",
          "aria-label": `Task ${n} time in ${unit === "s" ? "seconds" : "minutes"}`,
        })}
      </td>
      <td>{cell("predecessors", { "aria-label": `Task ${n} predecessors`, placeholder: "none" })}</td>
      <td>
        <button
          type="button"
          aria-label={`Remove task ${n}`}
          title="Remove task"
          className="h-10 w-10 rounded font-serif text-[24px] font-normal leading-none text-ink-muted hover:bg-tab hover:text-ink"
          onClick={onRemove}
        >
          ×
        </button>
      </td>
    </tr>
  );
}

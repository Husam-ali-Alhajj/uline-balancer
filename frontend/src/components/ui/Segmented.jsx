// A small switch between a few values, such as min | s (docs/design-v2/screens/04-balance).
// options: [{ value, text, label }], label is the full word for the tooltip and screen readers.
export default function Segmented({ label, options, value, onChange }) {
  return (
    <span role="group" aria-label={label} className="inline-flex rounded-[6px] border-[1.5px] border-ink font-mono text-[13px] font-semibold leading-[17px]">
      {options.map((option, i) => (
        <button
          key={option.value}
          type="button"
          title={option.label}
          aria-label={option.label}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`px-[11px] py-[5px] ${i === 0 ? "rounded-l-[4px]" : ""} ${i === options.length - 1 ? "rounded-r-[4px]" : ""} ${
            option.value === value ? "bg-ink text-paper" : "bg-card text-ink"
          }`}
        >
          {option.text}
        </button>
      ))}
    </span>
  );
}

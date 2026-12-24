// An on/off switch with its name next to it.
export default function Switch({ on, onChange, className = "", children, ...rest }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`btn inline-flex items-center gap-2 rounded font-mono text-[15px] font-semibold leading-5 ${className}`}
      {...rest}
    >
      <span aria-hidden="true" className={`flex h-5 w-9 items-center rounded-full border-[1.5px] border-ink px-[2px] ${on ? "justify-end bg-ink" : "bg-card"}`}>
        <span className={`h-3 w-3 rounded-full ${on ? "bg-paper" : "bg-ink"}`} />
      </span>
      {children}
    </button>
  );
}

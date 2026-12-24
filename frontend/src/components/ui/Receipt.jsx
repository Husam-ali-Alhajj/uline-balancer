// The receipt: a box with a dark title bar (docs/design-v2/screens/01-result-small).
export function Receipt({ title, className = "", children, ...rest }) {
  return (
    <section className={`overflow-hidden rounded-box border-[1.5px] border-ink bg-card ${className}`} {...rest}>
      <h2 className="bg-ink px-[18px] py-2.5 font-mono text-[14px] font-semibold leading-[18px] text-paper">{title}</h2>
      {children}
    </section>
  );
}

// One line of a receipt: a label on the left, its value on the right.
export function ReceiptRow({ label, children }) {
  return (
    <div
      className="flex min-h-[38px] items-center justify-between gap-3 border-t border-rule px-[18px] font-mono text-[14.5px] font-medium leading-5"
      data-metric={label}
    >
      <span className="text-ink-muted">{label}</span>
      <span className="num text-right font-bold">{children}</span>
    </div>
  );
}

// The big count with a few words next to it ("3", "operators, minimum 3, 4 workstations").
export function ReceiptCount({ value, lines, label }) {
  return (
    <div className="flex items-end gap-4 px-[18px] pb-3.5 pt-[25px]" data-metric={label}>
      <span className="text-[104px] font-medium leading-[86px]">{value}</span>
      <span className="font-mono text-[14.5px] font-semibold leading-[21px]">
        {lines.map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </span>
    </div>
  );
}

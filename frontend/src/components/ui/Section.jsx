// The title of a page and the line under it.
export function PageTitle({ children, sub }) {
  return (
    <>
      <h1 className="break-words text-[50px] font-medium leading-[54px] tracking-[-0.015em]">{children}</h1>
      {sub && <div className="mt-1 text-[20px] leading-7 text-ink-muted">{sub}</div>}
    </>
  );
}

// A part of a page, straight on the paper. rule: a line above it. aside: on the title's line. note: under the content.
export function Section({ title, aside, note, rule = false, className = "", children, ...rest }) {
  return (
    <section className={`min-w-0 ${rule ? "section-rule pt-[22px]" : ""} ${className}`} {...rest}>
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="flex-none text-[24px] font-semibold leading-7">{title}</h2>
        {aside}
      </div>
      {children}
      {note && <p className="mt-2.5 text-[17px] italic leading-6 text-ink-muted">{note}</p>}
    </section>
  );
}

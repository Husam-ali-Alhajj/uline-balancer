// The stamp under a result. reached: "Minimum reached" in red; otherwise in ink, never red, because a smaller number
// may be impossible.
export default function Seal({ reached, title, children }) {
  return (
    <div
      className={`inline-block -rotate-[4deg] rounded-md border-[3px] px-[18px] py-[9px] text-center font-mono text-[16px] font-bold leading-[22px] opacity-[.92] outline outline-[1.5px] outline-offset-[3px] ${
        reached ? "border-pencil text-pencil outline-pencil" : "border-ink text-ink outline-ink"
      }`}
      data-build="seal"
      data-testid="seal"
    >
      {title}
      <span className="block text-[13.5px] font-medium">{children}</span>
    </div>
  );
}

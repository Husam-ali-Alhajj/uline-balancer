// A short label on a row or a chart: "Bottleneck" and a failed run in red, everything else ("Full",
// "High idle", run states) in ink. small: the PDF report's size.
const TONES = {
  red: "border-pencil bg-card text-pencil",
  ink: "border-ink bg-card text-ink",
};

export default function Tag({ tone = "ink", small = false, children, ...rest }) {
  return (
    <span
      className={`inline-block whitespace-nowrap font-mono font-semibold ${
        small ? "rounded border px-1.5 text-[11px] leading-[15px]" : "rounded-md border-[1.5px] px-2 text-[12.5px] leading-5"
      } ${TONES[tone]}`}
      {...rest}
    >
      {children}
    </span>
  );
}

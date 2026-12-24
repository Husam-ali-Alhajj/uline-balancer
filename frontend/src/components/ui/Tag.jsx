// A short label on a row or a chart: "Bottleneck" and a failed run in red, everything else ("Full",
// "High idle", run states) in ink.
const TONES = {
  red: "border-pencil bg-card text-pencil",
  ink: "border-ink bg-card text-ink",
};

export default function Tag({ tone = "ink", children, ...rest }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-md border-[1.5px] px-2 font-mono text-[12.5px] font-semibold leading-5 ${TONES[tone]}`}
      {...rest}
    >
      {children}
    </span>
  );
}

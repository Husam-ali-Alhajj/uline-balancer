import { useLayoutEffect, useRef, useState } from "react";
import { num } from "../lib/format.js";
import { layoutU } from "../lib/uLayout.js";

// The U diagram (docs/design/design/Result.dc.html and UDiagram.dc.html), drawn from the run model's operators.
// Geometry comes from src/lib/uLayout.js; the width is the measured width of the container.
const FONT = "'IBM Plex Sans',system-ui,sans-serif";
const MONO = "'IBM Plex Mono',ui-monospace,Menlo,monospace";
const NAVY = "#142331";
const NAVY2 = "#203647";
const TEAL = "#087E78";
const TEAL2 = "#159A91";
const TEXT2 = "#5C6B74";
const CONV = "#D5DBDF";
const FLOW = "#D9694A";
const FLOWT = "#B4472C";
const CHIP_CHARS = 4; // a chip fits 4 characters; longer names are shortened, the full name is in the tooltip

const chipText = (name) => (name.length <= CHIP_CHARS ? name : `${name.slice(0, CHIP_CHARS - 1)}…`);
const pctOf = (op) => Math.round((op.loadPct ?? 0) * 100);

export default function UDiagram({ operators }) {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="min-w-0 rounded-lg border border-border bg-white" data-testid="u-diagram">
      <div className="px-4 pb-2 pt-3.5">
        <h2 className="text-sm font-semibold">Line layout</h2>
      </div>
      <div className="px-4 pb-4 pt-1">
        <div ref={ref}>{width > 0 && <Diagram operators={operators} width={width} />}</div>
        <Legend />
      </div>
    </section>
  );
}

function Diagram({ operators, width }) {
  const L = layoutU(operators, width);
  const { full, R, cw, ch } = L;

  return (
    <svg
      viewBox={`0 0 ${L.W} ${Math.round(L.H)}`}
      width={L.W}
      height={Math.round(L.H)}
      style={{ display: "block", width: "100%", height: "auto", maxWidth: L.W }}
      role="img"
      aria-label={`U-shaped line: ${operators.length} operators, each serving two opposite workstations on a conveyor`}
      data-bottom-operators={L.k}
      data-mode={full ? "full" : "compact"}
    >
      <defs>
        <pattern id="u-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="#E9EFF0" />
          <line x1="0" y1="0" x2="0" y2="6" stroke="#B3C4CB" strokeWidth="2.5" />
        </pattern>
      </defs>

      <path d={L.conveyor} fill="none" stroke={CONV} strokeWidth="16" strokeLinejoin="round" />

      {L.lines.map((l, i) => (
        <line key={i} {...l} stroke={TEAL2} strokeWidth="1.5" strokeDasharray="5 4" />
      ))}

      {L.arrows.map((pts, i) => (
        <polygon key={i} points={pts.map((p) => p.join(",")).join(" ")} fill={FLOW} />
      ))}

      {L.boxes.map((b) => (
        <g key={b.label} data-station={b.label} data-operator={`W${b.n}`} data-side={b.side}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="6" fill={NAVY2} />
          <text
            x={b.x + (full ? 10 : 8)}
            y={b.labelY}
            fontFamily={MONO}
            fontSize={full ? 13 : 11.5}
            fontWeight="600"
            fill="#fff"
          >
            {b.label}
          </text>
          {b.chips.map((c) => (
            <g key={c.name} data-task={c.name}>
              <title>{`${c.name}: ${num(c.time)} min`}</title>
              {b.side === "front" ? (
                <rect x={c.x} y={c.y} width={cw} height={ch} rx="3" fill="#fff" />
              ) : (
                <rect x={c.x + 0.75} y={c.y + 0.75} width={cw - 1.5} height={ch - 1.5} rx="3" fill="none" stroke="#fff" strokeWidth="1.5" />
              )}
              <text
                x={c.x + cw / 2}
                y={c.y + ch / 2 + 4}
                textAnchor="middle"
                fontFamily={MONO}
                fontSize={full ? 11.5 : 10.5}
                fontWeight="600"
                fill={b.side === "front" ? NAVY : "#fff"}
              >
                {chipText(c.name)}
              </text>
              {full && (
                <text x={c.x + cw + 10} y={c.y + ch - 4.5} fontFamily={MONO} fontSize="12" fill="#C3D0DA">
                  {num(c.time)} min
                </text>
              )}
            </g>
          ))}
        </g>
      ))}

      {L.hubs.map(({ op, cx, cy, caption, halo }) => (
        <g key={op.n} data-hub={`W${op.n}`}>
          <circle cx={cx} cy={cy} r={R} fill={TEAL} />
          <text
            x={cx}
            y={cy + (full ? 4.3 : 3.6)}
            textAnchor="middle"
            fontFamily={MONO}
            fontSize={full ? 12.5 : 9.5}
            fontWeight="600"
            fill="#fff"
          >
            W{op.n}
          </text>
          <Caption op={op} cx={cx} cy={cy} R={R} full={full} right={caption === "right"} halo={halo} />
        </g>
      ))}

      <text x={L.M} y="16" fontFamily={FONT} fontSize="14" fontWeight="600" fill={FLOWT}>Parts in</text>
      <text x={L.M} y="33" fontFamily={FONT} fontSize="12" fill={TEXT2}>Front side</text>
      <text x={L.W - L.M} y="16" textAnchor="end" fontFamily={FONT} fontSize="14" fontWeight="600" fill={FLOWT}>
        Parts out
      </text>
      <text x={L.W - L.M} y="33" textAnchor="end" fontFamily={FONT} fontSize="12" fill={TEXT2}>Back side</text>
      <line x1={L.Lx} y1={L.a0} x2={L.Lx} y2={L.y0 - 12} stroke={FLOW} strokeWidth="3" />
      <polygon points={`${L.Lx - 6},${L.y0 - 12} ${L.Lx + 6},${L.y0 - 12} ${L.Lx},${L.y0}`} fill={FLOW} />
      <line x1={L.Rx} y1={L.y0 - 12} x2={L.Rx} y2={L.a0 + 12} stroke={FLOW} strokeWidth="3" />
      <polygon points={`${L.Rx - 6},${L.a0 + 12} ${L.Rx + 6},${L.a0 + 12} ${L.Rx},${L.a0}`} fill={FLOW} />
      <text x={L.CX} y="22" textAnchor="middle" fontFamily={FONT} fontSize="12.5" fontWeight="500" fill={TEXT2}>
        Open end
      </text>
      {full && (
        <text x={L.CX} y="40" textAnchor="middle" fontFamily={FONT} fontSize="12" fontStyle="italic" fill={TEAL}>
          Operators move between opposite arms
        </text>
      )}
      <text x={L.CX} y={L.ylab} textAnchor="middle" fontFamily={FONT} fontSize="12.5" fontWeight="500" fill={TEXT2}>
        Closed end
      </text>
    </svg>
  );
}

function Caption({ op, cx, cy, R, full, right, halo }) {
  const pct = pctOf(op);
  const haloProps = halo ? { stroke: "#fff", strokeWidth: 5, strokeLinejoin: "round", paintOrder: "stroke" } : {};
  if (!full) {
    return (
      <text x={cx + R + 7} y={cy + 4} fontFamily={MONO} fontSize="11" fill={TEXT2} {...haloProps}>
        {pct}%
      </text>
    );
  }
  const text = `${num(op.work)} min · ${pct}%`;
  if (right) {
    return (
      <text x={cx + R + 10} y={cy + 4} fontFamily={MONO} fontSize="12" fill={TEXT2} {...haloProps}>
        {text}
      </text>
    );
  }
  const bw = 76;
  return (
    <>
      <text x={cx} y={cy + R + 15} textAnchor="middle" fontFamily={MONO} fontSize="12" fill={TEXT2}>
        {text}
      </text>
      <rect x={cx - bw / 2} y={cy + R + 21} width={bw} height="5" rx="1" fill="url(#u-hatch)" />
      <rect x={cx - bw / 2} y={cy + R + 21} width={(bw * Math.min(pct, 100)) / 100} height="5" rx="1" fill={TEAL} />
    </>
  );
}

function Legend() {
  const box = (inner) => (
    <svg width="34" height="16" viewBox="0 0 34 16" aria-hidden="true">
      <rect width="34" height="16" rx="3" fill={NAVY2} />
      {inner}
    </svg>
  );
  const items = [
    [box(<rect x="5" y="3" width="24" height="10" rx="2" fill="#fff" />), "Front task"],
    [box(<rect x="5.75" y="3.75" width="22.5" height="8.5" rx="2" fill="none" stroke="#fff" strokeWidth="1.5" />), "Back task"],
    [<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="8" fill={TEAL} /></svg>, "Operator (W)"],
    [<svg width="26" height="8" viewBox="0 0 26 8" aria-hidden="true"><rect width="26" height="8" rx="2" fill={CONV} /></svg>, "Conveyor"],
    [<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><polygon points="2,2 12,2 7,12" fill={FLOW} /></svg>, "Part flow"],
  ];
  return (
    <div className="mt-3 flex flex-wrap gap-x-[18px] gap-y-2 text-[12.5px] text-text-2">
      {items.map(([icon, label]) => (
        <span key={label} className="inline-flex items-center gap-[7px]">
          {icon}
          {label}
        </span>
      ))}
    </div>
  );
}

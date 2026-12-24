import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatDuration } from "../lib/format.js";
import { isOperatorSelected, onActivateKey } from "../lib/selection.js";
import { layoutU } from "../lib/uLayout.js";

// The U diagram (docs/design/Result.dc.html and UDiagram.dc.html), drawn from the run model's operators.
// Geometry comes from src/lib/uLayout.js; the width is the measured width of the container.
// Selection (RunPage): a box or circle selects its operator, a chip its task. Hover or focus on a chip shows a
// tooltip; it is an HTML overlay, so it never changes the diagram's size.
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
const RING = "#5CD1C6";
const SEL = "#E4F1F0";
const CHIP_CHARS = 4; // a chip fits 4 characters; longer names are shortened, the full name is in the tooltip
const TIP_W = 220;

const chipText = (name) => (name.length <= CHIP_CHARS ? name : `${name.slice(0, CHIP_CHARS - 1)}…`);
const pctOf = (op) => Math.round((op.loadPct ?? 0) * 100);
const sideWord = (side) => (side === "front" ? "front side" : "back side");
const listWords = (items) => (items.length ? items.join(", ") : "none");

// unit: "min" or "s", how times are shown.
// report: the PDF report's form (ReportPage): drawn at fixedWidth (no measuring, so it is complete on the first
// render), without the panel, the selection note and the tooltip, and nothing in it can be selected or hovered.
export default function UDiagram({ operators, selection, onSelect, relations, unit = "min", report = false, fixedWidth = 0 }) {
  const ref = useRef(null);
  const [measuredWidth, setWidth] = useState(0);
  const width = fixedWidth || measuredWidth;
  const [tip, setTip] = useState(null); // the chip under the pointer or keyboard focus

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || fixedWidth) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, [fixedWidth]);

  // Esc hides the tooltip (RunPage clears the selection on the same key).
  useEffect(() => {
    if (!tip) return undefined;
    const onKey = (e) => e.key === "Escape" && setTip(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tip]);

  const L = useMemo(() => (width > 0 ? layoutU(operators, width) : null), [operators, width]);

  if (report) {
    return (
      <div data-testid="u-diagram">
        {L && <Diagram L={L} operators={operators} unit={unit} interactive={false} />}
        <Legend />
      </div>
    );
  }

  return (
    <section className="min-w-0 card rounded-lg border border-border bg-white" data-testid="u-diagram">
      <div className="flex items-baseline justify-between gap-3 px-5 pb-2.5 pt-4">
        <h2 className="text-sm font-semibold">Line layout</h2>
        <SelectionNote operators={operators} selection={selection} unit={unit} />
      </div>
      <div className="px-5 pb-5 pt-1">
        <div ref={ref} className="relative">
          {L && (
            <Diagram
              L={L}
              operators={operators}
              unit={unit}
              selection={selection}
              onSelect={onSelect}
              relations={relations}
              onTip={setTip}
            />
          )}
          {L && tip && <Tooltip L={L} tip={tip} width={width} relations={relations} unit={unit} />}
        </div>
        <Legend />
      </div>
    </section>
  );
}

// "Operator W3 selected: 57 min work, 3 min idle, 95% load" (Result board), or the selected task.
function SelectionNote({ operators, selection, unit }) {
  const op = operators.find((o) => o.n === selection?.operator);
  let text = null;
  if (op) text = `Operator ${op.label} selected: ${formatDuration(op.work, unit)} work, ${formatDuration(op.idle, unit)} idle, ${pctOf(op)}% load`;
  if (selection?.task !== undefined) text = `Task ${selection.task} selected`;
  // Always rendered (one line, fixed height), so selecting never moves the diagram.
  return (
    <span className="truncate text-[12.5px] text-text" aria-live="polite" data-testid="selection-note">
      {text ?? "\u00a0"}
    </span>
  );
}

function Diagram({ L, operators, unit, selection, onSelect, relations, onTip, interactive = true }) {
  const { full, R, cw, ch } = L;
  // Buttons, focus and handlers only when the diagram can be used (not in the report).
  const act = (props) => (interactive ? props : {});
  // The ring is always there but transparent, so it can fade in and out (src/index.css, .u-ring).
  const ringProps = (selected, strokeWidth) =>
    act({ className: "u-ring", stroke: RING, strokeWidth, strokeOpacity: selected ? 1 : 0 });
  const selTask = selection?.task;
  const related = new Set(
    selTask !== undefined && relations
      ? [...(relations.predecessors[selTask] ?? []), ...(relations.successors[selTask] ?? [])]
      : [],
  );
  const selectedOp = selection?.operator;

  // Grouped per operator so the Tab order is W1, its boxes and chips, then W2, and so on.
  const groups = operators.map((op) => ({
    op,
    hub: L.hubs.find((h) => h.op.n === op.n),
    boxes: L.boxes.filter((b) => b.n === op.n).sort((a, b) => (a.side === "front" ? -1 : b.side === "front" ? 1 : 0)),
  }));

  return (
    <svg
      viewBox={`0 0 ${L.W} ${Math.round(L.H)}`}
      width={L.W}
      height={Math.round(L.H)}
      style={{ display: "block", width: "100%", height: "auto", maxWidth: L.W }}
      role="group"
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

      {selectedOp !== undefined && L.bands[selectedOp] && (
        <rect key={selectedOp} className="u-fade" {...pick(L.bands[selectedOp])} fill={SEL} data-testid="selection-band" />
      )}

      <path d={L.conveyor} fill="none" stroke={CONV} strokeWidth="16" strokeLinejoin="round" />

      {L.lines.map((l, i) => (
        <line key={i} {...l} stroke={TEAL2} strokeWidth="1.5" strokeDasharray="5 4" />
      ))}

      {L.arrows.map((pts, i) => (
        <polygon key={i} points={pts.map((p) => p.join(",")).join(" ")} fill={FLOW} />
      ))}

      {groups.map(({ op, hub, boxes }) => {
        const selected = isOperatorSelected(selection, op.n);
        const selectOp = () => onSelect({ operator: op.n });
        const stations = boxes.map((b) => b.label);
        return (
          <g key={op.n} data-operator-group={op.label}>
            <g
              data-hub={op.label}
              {...act({
                role: "button",
                tabIndex: 0,
                "aria-pressed": selected,
                "aria-label": `Operator ${op.label}, ${stations.length === 1 ? "workstation" : "workstations"} ${stations.join(" and ")}, load ${pctOf(op)} percent`,
                className: "u-focus cursor-pointer",
                onClick: selectOp,
                onKeyDown: onActivateKey(selectOp),
              })}
            >
              <circle cx={hub.cx} cy={hub.cy} r={R} fill={TEAL} {...ringProps(selected, 3)} />
              <text
                x={hub.cx}
                y={hub.cy + (full ? 4.3 : 3.6)}
                textAnchor="middle"
                fontFamily={MONO}
                fontSize={full ? 12.5 : 9.5}
                fontWeight="600"
                fill="#fff"
              >
                {op.label}
              </text>
              <Caption op={op} unit={unit} cx={hub.cx} cy={hub.cy} R={R} full={full} right={hub.caption === "right"} halo={hub.halo} />
            </g>

            {boxes.map((b) => (
              <g
                key={b.label}
                data-station={b.label}
                data-operator={op.label}
                data-side={b.side}
                {...act({
                  role: "button",
                  tabIndex: 0,
                  "aria-pressed": selected,
                  "aria-label": `Workstation ${b.label}, operator ${op.label}, ${sideWord(b.side)}, tasks ${b.chips.map((c) => c.name).join(", ")}`,
                  className: "u-focus cursor-pointer",
                  onClick: selectOp,
                  onKeyDown: onActivateKey(selectOp),
                })}
              >
                <rect
                  x={b.x}
                  y={b.y}
                  width={b.w}
                  height={b.h}
                  rx="6"
                  fill={NAVY2}
                  {...ringProps(selected, 2.5)}
                />
                <text x={b.x + (full ? 10 : 8)} y={b.labelY} fontFamily={MONO} fontSize={full ? 13 : 11.5} fontWeight="600" fill="#fff">
                  {b.label}
                </text>
                {b.chips.map((c) => {
                  const ring = c.name === selTask ? "sel" : related.has(c.name) ? "rel" : null;
                  const selectTask = () => onSelect({ task: c.name });
                  const showTip = () => onTip({ ...c, side: b.side, station: b.label, operator: op.label });
                  return (
                    <g
                      key={c.name}
                      data-task={c.name}
                      data-ring={ring ?? undefined}
                      {...act({
                        role: "button",
                        tabIndex: 0,
                        "aria-pressed": c.name === selTask,
                        "aria-label": `Task ${c.name}, ${formatDuration(c.time, unit)}, ${sideWord(b.side)}, workstation ${b.label}, operator ${op.label}`,
                        "aria-describedby": relations ? "u-tooltip" : undefined,
                        className: "u-focus cursor-pointer",
                        onClick: (e) => {
                          e.stopPropagation();
                          selectTask();
                        },
                        onKeyDown: onActivateKey(selectTask),
                        onMouseEnter: showTip,
                        onMouseLeave: () => onTip(null),
                        onFocus: (e) => {
                          e.stopPropagation();
                          showTip();
                        },
                        onBlur: () => onTip(null),
                      })}
                    >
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
                          {formatDuration(c.time, unit)}
                        </text>
                      )}
                      {ring && (
                        <rect
                          className="u-fade"
                          x={c.x - 3}
                          y={c.y - 3}
                          width={cw + 6}
                          height={ch + 6}
                          rx="5"
                          fill="none"
                          stroke={RING}
                          strokeWidth="2"
                          strokeDasharray={ring === "rel" ? "3 2" : undefined}
                        />
                      )}
                    </g>
                  );
                })}
              </g>
            ))}
          </g>
        );
      })}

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

const pick = ({ x, y, w, h, rx }) => ({ x, y, width: w, height: h, rx });

// The task popover (the only element with a shadow, tokens.txt). Placed under the chip, inside the panel width.
function Tooltip({ L, tip, width, relations, unit }) {
  const scale = width / L.W; // the svg is drawn at the container width
  const left = Math.min(Math.max(0, (tip.x + L.cw / 2) * scale - TIP_W / 2), Math.max(0, width - TIP_W));
  const top = (tip.y + L.ch) * scale + 8;
  const rows = [
    ["Time", formatDuration(tip.time, unit)],
    ["Side", tip.side === "front" ? "Front" : "Back"],
    ["Workstation", tip.station],
    ["Operator", tip.operator],
  ];
  if (relations) {
    rows.push(["Predecessors", listWords(relations.predecessors[tip.name] ?? [])]);
    rows.push(["Successors", listWords(relations.successors[tip.name] ?? [])]);
  }
  return (
    <div
      id="u-tooltip"
      role="tooltip"
      className="pointer-events-none absolute z-10 rounded bg-navy px-3 py-2.5 text-[12.5px] shadow-popover"
      style={{ left, top, width: TIP_W }}
      data-testid="task-tooltip"
    >
      <div className="mb-1 break-words font-mono font-semibold text-white">Task {tip.name}</div>
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-3 leading-[18px]">
          <span className="text-[#C3D0DA]">{label}</span>
          <span className="break-words text-right font-mono text-white">{value}</span>
        </div>
      ))}
    </div>
  );
}

function Caption({ op, unit, cx, cy, R, full, right, halo }) {
  const pct = pctOf(op);
  const haloProps = halo ? { stroke: "#fff", strokeWidth: 5, strokeLinejoin: "round", paintOrder: "stroke" } : {};
  if (!full) {
    return (
      <text x={cx + R + 7} y={cy + 4} fontFamily={MONO} fontSize="11" fill={TEXT2} {...haloProps}>
        {pct}%
      </text>
    );
  }
  const text = `${formatDuration(op.work, unit)} · ${pct}%`;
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

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatDuration } from "../../lib/format.js";
import { CARD, HATCH, INK, MUTED, PAPER, RED, bounds, boxHeight, boxWidth, buildScene, placeBoxes } from "../../lib/lineScene.js";
import { onActivateKey, selectionText } from "../../lib/selection.js";

// The 3D drawing of a small line (docs/design-v2/screens/01-result-small), from the run model. Geometry:
// src/lib/lineScene.js; the width is the measured width of the container, so text keeps its size.
// Selection (RunPage): an operator or a station box selects the operator, a stack or a row in a box selects the task;
// everything else fades, and red lines go to the tasks before and after a selected task.
// Two layers: the drawing, painted back to front, takes the mouse; above it, invisible buttons in reading order
// (W1, its stations, their tasks, then W2) take the keyboard and screen readers.
const MAX_W = 900;
const TIP_W = 230;
const pctOf = (op) => Math.round((op.loadPct ?? 0) * 100);
const shorten = (name, max) => (name.length <= max ? name : `${name.slice(0, max - 1)}…`);
const listWords = (items) => (items?.length ? items.join(", ") : "none");
const points = (pts) => pts.map((p) => p.join(",")).join(" ");
const clamp = (x, low, high) => Math.min(Math.max(x, low), Math.max(low, high));

export default function LineScene({ model, unit, selection, onSelect, relations }) {
  const frame = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.min(MAX_W, Math.floor(entry.contentRect.width))));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  const drawing = useMemo(() => {
    if (!width) return null;
    const scene = buildScene(model, { width: width * 0.9124, unit }); // the rest is room for "Parts in" and the boxes
    return { scene, ...placeBoxes(scene, width) };
  }, [model, unit, width]);

  return (
    <section aria-label="Line layout" className="min-w-0" data-testid="line-scene">
      <div ref={frame} className="relative">
        {drawing && (
          <Drawing
            {...drawing}
            width={width}
            model={model}
            unit={unit}
            selection={selection}
            onSelect={onSelect}
            relations={relations}
          />
        )}
      </div>
      <p className="mt-2.5 min-h-6 text-[17px] italic leading-6 text-ink-muted" aria-live="polite" data-testid="selection-note">
        {selectionText(model.operators, selection, unit) ??
          (drawing?.scene.blocks ? "Each block is one minute of work." : "The height of a stack is its share of the cycle time.")}
      </p>
    </section>
  );
}

function Drawing({ scene, boxes, dx, dy, height, width, model, unit, selection, onSelect, relations }) {
  const [hint, setHint] = useState(null); // under the pointer or focus: { task, x, y } or { station }
  const buttons = useRef({}); // the invisible button of each part, by name

  const stationOf = (id) => scene.stations.find((s) => s.id === id);
  const taskStation = (name) => scene.stations.find((s) => s.tasks.some((t) => t.name === name));
  const task = selection?.task;
  const before = relations?.predecessors[task] ?? [];
  const after = relations?.successors[task] ?? [];
  const activeOperator = selection?.operator ?? (task !== undefined ? taskStation(task)?.n : undefined);
  const keptTasks = task !== undefined ? new Set([task, ...before, ...after]) : null;
  const keepsOperator = (n) => !selection || n === activeOperator;
  const keepsTask = (name, n) => (keptTasks ? keptTasks.has(name) : keepsOperator(n));
  const keepsStation = (st) => st.tasks.some((t) => keepsTask(t.name, st.n));
  const fade = (kept) => `line-part${kept ? "" : " line-dim"}`;

  const stacks = useMemo(
    () =>
      Object.fromEntries(
        scene.objects
          .filter((o) => o.kind === "stack")
          .map((o) => {
            const b = bounds(o);
            return [o.tasks[0], { x: b.x0 + dx, y: b.y0 + dy, w: b.x1 - b.x0, h: b.y1 - b.y0 }];
          }),
      ),
    [scene, dx, dy],
  );
  const showTask = (name) => {
    const s = stacks[name];
    setHint({ task: name, x: s.x + s.w / 2, y: s.y + s.h + 6 });
  };
  const hasBoxes = boxes.length > 0;
  const showStation = (id) => setHint(hasBoxes ? null : { station: id });
  // Leaving a part with the mouse: a station's box stays open while its button has the focus.
  const leave = () => {
    const focused = scene.stations.find((s) => buttons.current[s.id] === document.activeElement);
    setHint(focused && !hasBoxes ? { station: focused.id } : null);
  };
  // A click moves the focus too, so the keyboard goes on from there.
  const click = (key, next) => (event) => {
    event.stopPropagation();
    buttons.current[key]?.focus({ preventScroll: true });
    onSelect(next);
  };
  const mouseTask = (name) => ({ onClick: click(`task ${name}`, { task: name }), onMouseEnter: () => showTask(name), onMouseLeave: leave });

  // The invisible buttons. rect: the part's place, which also gives the focus ring its size.
  const button = (key, rect, { label, pressed, next, onFocus, ...data }) => (
    <g
      key={key}
      ref={(el) => {
        buttons.current[key] = el;
      }}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={pressed}
      aria-describedby={hint?.task !== undefined && key === `task ${hint.task}` ? "line-tooltip" : undefined}
      onClick={() => onSelect(next)}
      onKeyDown={onActivateKey(() => onSelect(next))}
      onFocus={onFocus}
      onBlur={() => setHint(null)}
      {...data}
    >
      <rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} rx="4" fill="transparent" />
    </g>
  );

  const open = hint?.station && stationOf(hint.station);
  const [inX, inY] = [scene.partsIn[0] + dx, scene.partsIn[1] + dy];
  const [outX, outY] = [scene.partsOut[0] + dx, scene.partsOut[1] + dy];
  const inText = Math.max(0, inX - 110);
  const handSize = width < 860 ? 27 : 30;

  return (
    <>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={`U-shaped line: ${model.operators.length} operators, each serving two opposite workstations on a conveyor`} className="block" data-mode={scene.mode}>
        <defs>
          <pattern id="line-belt" width="7" height="7" patternUnits="userSpaceOnUse">
            <path d="M0 3.5H7" stroke={HATCH} strokeWidth="2.2" />
          </pattern>
          <OperatorPatterns />
          <marker id="line-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto">
            <path d="M0 0L10 5L0 10z" fill={RED} />
          </marker>
        </defs>

        <g aria-hidden="true">
          <g transform={`translate(${dx} ${dy})`}>
            {scene.floor.map((s, i) => <Shape key={i} shape={s} />)}
            {scene.reach.map((r) => (
              <path
                key={r.station}
                className={fade(keptTasks ? keepsStation(stationOf(r.station)) && r.n === activeOperator : keepsOperator(r.n))}
                d={`M${r.a}L${r.b}`}
                stroke={INK}
                strokeWidth="2.2"
                strokeDasharray="7 6"
              />
            ))}
            {scene.belt.map((s, i) => <Shape key={i} shape={s} />)}
            {scene.arrows.map((pts, i) => <polygon key={i} points={points(pts)} fill={INK} />)}
            {!hasBoxes &&
              scene.stations.map((st) => (
                <text
                  key={st.id}
                  x={st.namePos[0]}
                  y={st.namePos[1] + 4.5}
                  textAnchor="middle"
                  className={`${fade(keepsStation(st))} cursor-pointer font-mono text-[13px] font-semibold`}
                  fill={INK}
                  onClick={click(st.id, { operator: st.n })}
                  onMouseEnter={() => showStation(st.id)}
                  onMouseLeave={leave}
                >
                  {st.id}
                </text>
              ))}
            {scene.objects.map((o) =>
              o.kind === "operator" ? (
                <g key={o.operator} className={`${fade(keepsOperator(o.n))} cursor-pointer`} onClick={click(o.operator, { operator: o.n })}>
                  <OperatorFigure operator={o} />
                </g>
              ) : (
                <g key={o.tasks[0]} className={`${fade(keepsTask(o.tasks[0], o.n))} cursor-pointer`} {...mouseTask(o.tasks[0])}>
                  <Stack stack={o} />
                </g>
              ),
            )}
          </g>

          <text x={inText} y={inY - 38} fill={RED} className="font-hand font-bold" fontSize={handSize}>Parts in</text>
          <path d={pencilArrow(Math.max(37, inX - 55), inY - 22, inX + 13, inY + 12, -8)} {...PENCIL} />
          <text x={outX - 49} y={outY - 20} textAnchor="end" fill={RED} className="font-hand font-bold" fontSize={handSize}>Parts out</text>
          <path d={pencilArrow(outX + 13, outY + 12, outX - 43, outY - 18, -8)} {...PENCIL} />

          {boxes.map((b) => (
            <g key={b.station.id} className={fade(keepsStation(b.station))}>
              <polyline points={points(b.leader)} fill="none" stroke={MUTED} strokeWidth="1.5" pointerEvents="none" />
              <circle cx={b.leader[2][0]} cy={b.leader[2][1]} r="4.5" fill={PAPER} stroke={INK} strokeWidth="1.6" pointerEvents="none" />
              <StationBox
                {...b}
                blocks={scene.blocks}
                unit={unit}
                onClick={click(b.station.id, { operator: b.station.n })}
                onTask={(name, y) => ({ ...mouseTask(name), onMouseEnter: () => setHint({ task: name, x: b.x + b.w / 2, y }) })}
              />
            </g>
          ))}

          {task !== undefined && stacks[task] && (
            <g pointerEvents="none" data-testid="task-lines">
              {before.map((name) => <DependencyLine key={`before ${name}`} from={stacks[name]} to={stacks[task]} />)}
              {after.map((name) => <DependencyLine key={`after ${name}`} from={stacks[task]} to={stacks[name]} />)}
            </g>
          )}
        </g>

        <g pointerEvents="none">
          {model.operators.map((op) => {
            const figure = bounds(scene.objects.find((o) => o.operator === op.label && o.kind === "operator"));
            const stations = scene.stations.filter((s) => s.n === op.n);
            const ids = stations.map((s) => s.id);
            return (
              <g key={op.n} data-operator-group={op.label}>
                {button(
                  op.label,
                  { x: figure.x0 + dx, y: figure.y0 + dy, w: figure.x1 - figure.x0, h: figure.y1 - figure.y0 },
                  {
                    label: `Operator ${op.label}, ${ids.length === 1 ? "workstation" : "workstations"} ${ids.join(" and ")}, load ${pctOf(op)} percent`,
                    pressed: selection?.operator === op.n,
                    next: { operator: op.n },
                    "data-hub": op.label,
                  },
                )}
                {stations.map((st) => {
                  const box = boxes.find((b) => b.station === st);
                  return (
                    <g key={st.id}>
                      {button(st.id, box ?? { x: st.namePos[0] + dx - 14, y: st.namePos[1] + dy - 10, w: 28, h: 20 }, {
                        label: `Workstation ${st.id}, operator ${op.label}, ${st.side} side, tasks ${st.tasks.map((t) => t.name).join(", ")}`,
                        pressed: selection?.operator === op.n,
                        next: { operator: op.n },
                        onFocus: () => showStation(st.id),
                        "data-station": st.id,
                        "data-side": st.side,
                      })}
                      {st.tasks.map((t) =>
                        button(`task ${t.name}`, stacks[t.name], {
                          label: `Task ${t.name}, ${formatDuration(t.time, unit)}, ${st.side} side, workstation ${st.id}, operator ${op.label}`,
                          pressed: task === t.name,
                          next: { task: t.name },
                          onFocus: () => showTask(t.name),
                          "data-task": t.name,
                        }),
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>

        {/* More than 4 stations: the box of the one under the pointer or focus. */}
        {open && (
          <g pointerEvents="none" aria-hidden="true" data-testid="open-station">
            <StationBox {...openPlace(open, dx, dy, width, height)} station={open} blocks={scene.blocks} unit={unit} />
          </g>
        )}
      </svg>
      {hint?.task !== undefined && <TaskTooltip hint={hint} station={taskStation(hint.task)} width={width} relations={relations} unit={unit} />}
    </>
  );
}

function openPlace(station, dx, dy, width, height) {
  const [w, h] = [boxWidth(width), boxHeight(station)];
  const [x, y] = [station.namePos[0] + dx, station.namePos[1] + dy];
  return { x: clamp(x - w / 2, 1, width - w - 1), y: y + 16 + h < height ? y + 16 : Math.max(1, y - 16 - h), w, h };
}

const PENCIL = { fill: "none", stroke: RED, strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" };

// A hand-drawn arrow from a to b, bent to one side.
function pencilArrow(ax, ay, bx, by, bend) {
  const length = Math.hypot(bx - ax, by - ay);
  const cx = (ax + bx) / 2 - ((by - ay) / length) * bend;
  const cy = (ay + by) / 2 + ((bx - ax) / length) * bend;
  const angle = Math.atan2(by - cy, bx - cx);
  const wing = (turn) => `${bx - 15 * Math.cos(angle + turn)} ${by - 15 * Math.sin(angle + turn)}`;
  return `M${ax} ${ay}Q${cx} ${cy} ${bx} ${by}M${wing(0.5)}L${bx} ${by}L${wing(-0.5)}`;
}

// Which operator a stack belongs to: W1 plain, W2 lines, W3 dots, W4 crossed lines.
function OperatorPatterns() {
  const line = { stroke: INK, strokeWidth: 1.2, opacity: 0.7 };
  return (
    <>
      <pattern id="line-op-2" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-50)">
        <path d="M0 3.5H7" {...line} />
      </pattern>
      <pattern id="line-op-3" width="7" height="7" patternUnits="userSpaceOnUse">
        <circle cx="1.75" cy="1.75" r="1" fill={INK} />
        <circle cx="5.25" cy="5.25" r="1" fill={INK} />
      </pattern>
      <pattern id="line-op-4" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <path d="M0 4H8M4 0V8" {...line} />
      </pattern>
    </>
  );
}

function Shape({ shape }) {
  if (shape.type === "line") return <path d={`M${shape.a}L${shape.b}`} stroke={shape.stroke} strokeWidth={shape.sw} />;
  const fill = shape.fill === "hatch" ? "url(#line-belt)" : shape.fill;
  return <polygon points={points(shape.points)} fill={fill} stroke={shape.stroke} strokeWidth={shape.sw} strokeLinejoin="round" />;
}

function Stack({ stack }) {
  const [name] = stack.labels;
  const left = stack.shapes.find((s) => s.face === "left");
  const text = shorten(name.text, 4);
  return (
    <>
      {stack.shapes.map((s, i) => (
        <g key={i}>
          <Shape shape={s} />
          {s === left && stack.n > 1 && <polygon points={points(s.points)} fill={`url(#line-op-${stack.n})`} />}
        </g>
      ))}
      <text
        x={name.x}
        y={name.y}
        dy="0.33em"
        textAnchor="middle"
        className="font-serif font-semibold"
        fontSize={Math.max(12, text.length > 2 ? name.size * 0.68 : name.size)}
        fill={INK}
      >
        {text}
      </text>
    </>
  );
}

function OperatorFigure({ operator: { at, scale, operator } }) {
  return (
    <g transform={`translate(${at})`}>
      <g transform={`scale(${scale})`}>
        <ellipse rx="29" ry="14" fill={PAPER} stroke={INK} strokeWidth="1.5" />
        <path d="M-20 0v-32a20 20 0 0 1 40 0v32a20 9 0 0 1-40 0z" fill={INK} />
        <circle cy="-58" r="13" fill={PAPER} stroke={INK} strokeWidth="1.8" />
        <path d="M-18 -61h36M-13.5 -61a13.5 13.5 0 0 1 27 0z" fill={INK} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
      </g>
      <text y={-20 * scale} dy="0.35em" textAnchor="middle" className="font-mono font-bold" fontSize={Math.max(12, 14 * scale)} fill={PAPER}>
        {operator}
      </text>
    </g>
  );
}

// A station: its number, side and operator, then one row per task with a small block per minute.
// onTask(name, y): the mouse handlers of a task's row.
function StationBox({ station, x, y, w, h, blocks, unit, onClick, onTask }) {
  const top = (i) => y + 37 + i * 29;
  return (
    <g onClick={onClick} className={onClick ? "cursor-pointer" : undefined}>
      <rect x={x + 0.75} y={y + 0.75} width={w - 1.5} height={h - 1.5} rx="7" fill={CARD} stroke={INK} strokeWidth="1.5" />
      <path d={`M${x} ${y + 30}V${y + 7}a7 7 0 0 1 7 -7H${x + w - 7}a7 7 0 0 1 7 7V${y + 30}z`} fill={INK} />
      <text x={x + 12} y={y + 20} className="font-mono text-[14px] font-bold" fill={PAPER}>{station.id}</text>
      <text x={x + w - 12} y={y + 20} textAnchor="end" className="font-mono text-[13px] font-medium" fill={PAPER}>
        {station.side}, {station.operator}
      </text>
      {station.tasks.map((t, i) => {
        const time = formatDuration(t.time, unit);
        const nameRoom = w - 33 - time.length * 8.1 - (blocks ? Math.min(44, t.time * 11) : 0);
        const name = shorten(t.name, Math.max(3, Math.floor(nameRoom / 10)));
        const timeX = x + 12 + Math.max(25, name.length * 10 + 9);
        const room = x + w - 12 - (timeX + time.length * 8.1 + 8);
        const pitch = Math.min(11, room / t.time);
        return (
          <g key={t.name} {...onTask?.(t.name, top(i) + 31)}>
            <rect x={x + 2} y={top(i)} width={w - 4} height="29" rx="5" fill="transparent" />
            <text x={x + 12} y={top(i) + 20} className="font-serif text-[18px] font-semibold" fill={INK}>{name}</text>
            <text x={timeX} y={top(i) + 19} className="font-mono text-[13.5px] font-medium" fill={INK}>{time}</text>
            {blocks &&
              Array.from({ length: t.time }, (_, k) => (
                <rect key={k} x={x + w - 12 - (k + 1) * pitch + pitch * 0.18} y={top(i) + 7.5} width={pitch * 0.82} height="14" fill={INK} />
              ))}
          </g>
        );
      })}
    </g>
  );
}

function DependencyLine({ from, to }) {
  if (!from || !to) return null;
  const [ax, ay, bx, by] = [from.x + from.w / 2, from.y + 8, to.x + to.w / 2, to.y + 4];
  return (
    <path d={`M${ax} ${ay}Q${(ax + bx) / 2} ${Math.min(ay, by) - 60} ${bx} ${by}`} fill="none" stroke={RED} strokeWidth="3" strokeLinecap="round" markerEnd="url(#line-arrow)" />
  );
}

function TaskTooltip({ hint, station, width, relations, unit }) {
  const task = station.tasks.find((t) => t.name === hint.task);
  const rows = [
    ["Time", formatDuration(task.time, unit)],
    ["Side", station.side === "front" ? "Front" : "Back"],
    ["Workstation", station.id],
    ["Operator", station.operator],
    ...(relations
      ? [
          ["Predecessors", listWords(relations.predecessors[task.name])],
          ["Successors", listWords(relations.successors[task.name])],
        ]
      : []),
  ];
  return (
    <div
      id="line-tooltip"
      role="tooltip"
      className="pointer-events-none absolute z-10 rounded-station border-[1.5px] border-ink bg-card px-3 py-2 font-mono text-[13px] font-medium leading-5"
      style={{ left: clamp(hint.x - TIP_W / 2, 0, width - TIP_W), top: hint.y, width: TIP_W }}
      data-testid="task-tooltip"
    >
      <p className="break-words font-serif text-[18px] font-semibold leading-6">Task {task.name}</p>
      {rows.map(([label, value]) => (
        <p key={label} className="flex justify-between gap-3">
          <span className="text-ink-muted">{label}</span>
          <span className="min-w-0 break-words text-right font-bold">{value}</span>
        </p>
      ))}
    </div>
  );
}

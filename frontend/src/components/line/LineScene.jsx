import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatDuration } from "../../lib/format.js";
import { dotsPath, hatchPath } from "../../lib/hatch.js";
import {
  BOX_ROWS, CARD, HATCH, INK, MUTED, PAPER, RED,
  bounds, boxHeight, boxWidth, buildScene, designWidth, placeBoxes, sceneMode, screenWidth, sharedScale,
} from "../../lib/lineScene.js";
import Button from "../ui/Button.jsx";
import Grow from "../ui/Grow.jsx";
import Switch from "../ui/Switch.jsx";
import PartsFlow, { CYCLE_S } from "./PartsFlow.jsx";
import { reducedMotion } from "../../lib/motion.js";
import { scrollBehavior } from "../../lib/reveal.js";
import { keptBy, onActivateKey, selectionText, isOperator } from "../../lib/selection.js";

// The 3D drawing of a line (docs/design-v2/screens/01 to 03), from the run model. Geometry: src/lib/lineScene.js; the
// width is the measured width of the container, so text keeps its size.
// Small lines have one stack per task and a box for each station. Large lines have one stack per station; its box opens
// when the station is pointed at or has the focus, and operators marked High idle are white.
// Selection (RunPage): an operator, a station (its box stays open) or a task on a stack or in a box; everything else
// fades, and red lines go to the tasks before and after a selected task. The floor clears it. Pointing at a part shows
// the same lightly while nothing is selected.
// Two svgs on top of each other: the floor with the conveyor, then everything that stands on it; the moving parts of "Run
// the line" lie between them (PartsFlow.jsx).
// The upper one has two layers: the drawing, painted back to front, takes the mouse; above it, invisible buttons in reading order
// (W1, its stations, their tasks, then W2) take the keyboard and screen readers.
// head, corner, foot: what the page puts in the upper left, upper right and lower left corners of a wide drawing.
// onDrawn: called once, when the drawing is there and not yet painted. onReplay: shows Replay (hooks/useBuild.js)
// and the switch "Run the line", which is on at first; the parts wait while the line is being built (building).
// readOnly: nothing to select, but as wide as its container, so text keeps its size (Dashboard).
// scaleWith: the model of another drawing, to draw both at the same scale (Compare). note={false}: no line under it.
// fixedWidth, fixedHeight: read-only and made to fit this space (the PDF report). It is drawn smaller first, with names
// of the same size; only a line that has no room for its names is scaled down.
const TIP_W = 230;
const pctOf = (op) => Math.round((op.loadPct ?? 0) * 100);
const shorten = (name, max) => (name.length <= max ? name : `${name.slice(0, max - 1)}…`);
const listWords = (items) => (items?.length ? items.join(", ") : "none");
const points = (pts) => pts.map((p) => p.join(",")).join(" ");
const clamp = (x, low, high) => Math.min(Math.max(x, low), Math.max(low, high));
const middleOf = (r) => `${r.x + r.w / 2}px ${r.y + r.h / 2}px`;
const toRect = (b, dx, dy) => ({ x: b.x0 + dx, y: b.y0 + dy, w: b.x1 - b.x0, h: b.y1 - b.y0 });

// room: the width it is placed in, when that is more than the drawing's own.
function makeDrawing(model, unit, width, cards, room = width, scaleWith = null) {
  // Around a small line there is room for "Parts in" and the boxes.
  const inner = (m, w) => (sceneMode(m) === "small" ? w * 0.9124 : w);
  const shared = scaleWith && sharedScale([model, scaleWith], [inner(model, width), inner(scaleWith, screenWidth(scaleWith, room))], unit);
  const scene = buildScene(model, { width: inner(model, width), unit, shared });
  const full = Math.max(room, Math.ceil(scene.width));
  return { scene, width: full, ...placeBoxes(scene, full, cards) };
}

// -> the drawing and the scale it needs to fit.
function fitDrawing(model, unit, room, height, cards) {
  let width = Math.min(room, designWidth(model));
  let drawing = makeDrawing(model, unit, width, cards, room);
  while (drawing.height > height && width > room * 0.5) {
    width -= 15;
    const smaller = makeDrawing(model, unit, width, cards, room);
    if (smaller.scene.width >= drawing.scene.width) break; // its names need this width
    drawing = smaller;
  }
  return { drawing, zoom: Math.min(1, room / drawing.width, height / drawing.height) };
}

export default function LineScene({ model, unit = "min", selection = null, onSelect, relations, onDrawn, onReplay, building = false, head, corner, foot, readOnly = false, scaleWith = null, note = true, fixedWidth = 0, fixedHeight = Infinity }) {
  const frame = useRef(null);
  const headRef = useRef(null);
  const cornerRef = useRef(null);
  const footRef = useRef(null);
  const [flowing, setFlowing] = useState(() => Boolean(onReplay) && !reducedMotion()); // "Run the line"
  const [size, setSize] = useState(null); // { width, head, corner, foot }, measured

  useLayoutEffect(() => {
    const measure = () => {
      const of = (el) => (el ? { w: el.offsetWidth, h: el.offsetHeight } : undefined);
      const next = { width: fixedWidth || Math.floor(frame.current.clientWidth), head: of(headRef.current), corner: of(cornerRef.current), foot: of(footRef.current) };
      // The observer also reports once at the start: the same size must not draw the line a second time.
      setSize((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    [frame.current, headRef.current, cornerRef.current, footRef.current].forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, [fixedWidth]);

  const fixed = fixedWidth > 0;
  const still = fixed || readOnly;
  const { drawing, zoom } = useMemo(() => {
    if (!size) return {};
    if (fixed) return fitDrawing(model, unit, fixedWidth, fixedHeight, size);
    const width = screenWidth(model, size.width);
    // The boxes of a small line stay close to it, so their lines do not cross "Parts in".
    return { drawing: makeDrawing(model, unit, width, size, sceneMode(model) === "small" ? width : size.width, scaleWith) };
  }, [scaleWith, model, unit, fixed, fixedWidth, fixedHeight, size]);

  const drawn = Boolean(drawing);
  useLayoutEffect(() => {
    if (drawn) onDrawn?.();
  }, [drawn, onDrawn]);

  // A drawing wider than the page scrolls sideways to a selected part.
  const scrolls = !fixed && drawing && drawing.width > size.width;
  useEffect(() => {
    if (!scrolls || !selection) return;
    const box = frame.current.getBoundingClientRect();
    const rects = [...frame.current.querySelectorAll("[aria-pressed=true]")].map((el) => el.getBoundingClientRect());
    if (!rects.length || rects.every((r) => r.left >= box.left && r.right <= box.right)) return;
    const middle = (Math.min(...rects.map((r) => r.left)) + Math.max(...rects.map((r) => r.right))) / 2;
    frame.current.scrollBy({ left: middle - (box.left + box.right) / 2, behavior: scrollBehavior() });
  }, [scrolls, selection]);

  const picture = drawing && (
    <Drawing {...drawing} still={still} model={model} unit={unit} selection={selection} onSelect={onSelect} relations={relations} flowing={flowing && !building} />
  );
  return (
    <section aria-label="Line layout" className="min-w-0" data-testid="line-scene">
      <div ref={frame} className={scrolls ? "overflow-x-auto" : ""}>
        <div className="relative mx-auto" style={drawing ? { width: drawing.width, zoom } : undefined}>
          {head && <div ref={headRef} className="absolute left-0 right-[394px] top-0">{head}</div>}
          {corner && <div ref={cornerRef} className="absolute right-0 top-0">{corner}</div>}
          {foot && <div ref={footRef} className="absolute bottom-0 left-0">{foot}</div>}
          {picture}
        </div>
      </div>
      {note && (
        <div className="mt-2.5 flex items-start justify-between gap-6">
          <p className="min-h-6 text-[17px] italic leading-6 text-ink-muted" aria-live="polite" data-testid="selection-note">
            {selectionText(model.operators, selection, unit, relations) ??
              sceneNote(model, drawing?.scene) + (flowing ? ` One part leaves in every cycle: ${formatDuration(model.cycleTime, unit)}, shown in ${CYCLE_S} seconds.` : "")}
          </p>
          {onReplay && (
            <div className="flex flex-none items-center gap-6 motion-reduce:hidden">
              <Switch on={flowing} onChange={setFlowing}>Run the line</Switch>
              <Button variant="quiet" title="Build the line again" onClick={onReplay}>Replay</Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function sceneNote(model, scene) {
  if (sceneMode(model) === "small") {
    return scene?.blocks ? "Each block is one minute of work." : "The height of a stack is its share of the cycle time.";
  }
  const white = model.operators.some((op) => op.isHighIdle) ? " White operators have more than 20% free time." : "";
  return `Each stack is a station with its tasks. A taller stack uses more of the cycle.${white}`;
}

function Drawing({ scene, boxes, dx, dy, height, width, still, model, unit, selection, onSelect, relations, flowing }) {
  const [hint, setHint] = useState(null); // under the pointer or focus: { station } or { station, task }
  const [over, setOver] = useState(null); // under the pointer, written like a selection
  const buttons = useRef({}); // the invisible button of each part, by name
  useEffect(() => {
    if (!selection) setHint(null); // Esc also closes the box or tooltip
  }, [selection]);

  // The order a part meets the stacks (lib/buildLine.js): one stack per task on a small line, otherwise per station.
  const order = scene.stations.flatMap((s) => (scene.mode === "small" ? s.tasks.map((t) => ({ id: t.name, st: s })) : [{ id: s.id, st: s }]));
  const buildOf = (name, isIt) => ({ "data-build": name, "data-at": order.findIndex(isIt) });

  const stationOf = (id) => scene.stations.find((s) => s.id === id);
  const taskStation = (name) => scene.stations.find((s) => s.tasks.some((t) => t.name === name));
  const task = selection?.task;
  const before = relations?.predecessors[task] ?? [];
  const after = relations?.successors[task] ?? [];
  const kept = keptBy(selection ?? over, model, relations);
  const keepsOperator = (n) => !kept || n === kept.operator;
  const keepsTasks = (names) => !kept || names.some((name) => kept.tasks.has(name));
  const keepsStation = (st) => keepsTasks(st.tasks.map((t) => t.name));
  const fade = (stays) => `line-part${stays ? "" : selection ? " line-dim" : " line-soft"}`;

  // Where things are in the drawing: the stacks of a station together, and each task's part.
  const { parts, stacks } = useMemo(() => {
    const result = { parts: {}, stacks: {} };
    for (const o of scene.objects) {
      if (o.kind !== "stack") continue;
      for (const p of o.parts) result.parts[p.task] = { rect: toRect(bounds(p), dx, dy), at: [p.at[0] + dx, p.at[1] + dy], points: p.points };
      const r = toRect(bounds(o), dx, dy);
      const s = result.stacks[o.station] ?? r;
      const [x, y] = [Math.min(r.x, s.x), Math.min(r.y, s.y)];
      result.stacks[o.station] = { x, y, w: Math.max(r.x + r.w, s.x + s.w) - x, h: Math.max(r.y + r.h, s.y + s.h) - y };
    }
    return result;
  }, [scene, dx, dy]);

  const hasBoxes = boxes.length > 0;
  const showTask = (name, y) => setHint({ station: taskStation(name).id, task: name, y });
  const showStation = (id) => setHint(hasBoxes ? null : { station: id });
  // Leaving a part with the mouse: a station's box stays open while its button has the focus.
  const leave = () => {
    setOver(null);
    const focused = scene.stations.find((s) => buttons.current[s.id] === document.activeElement);
    setHint(focused && !hasBoxes ? { station: focused.id } : null);
  };
  // A click moves the focus too, so the keyboard goes on from there.
  const click = (key, next) => (event) => {
    event.stopPropagation();
    buttons.current[key]?.focus({ preventScroll: true });
    onSelect(next);
  };
  const mouse = (props) => (still ? {} : props);
  const mouseTask = (name, y) =>
    mouse({ onClick: click(`task ${name}`, { task: name }), onMouseEnter: () => { setOver({ task: name }); showTask(name, y); }, onMouseLeave: leave });
  const mouseStation = (st) =>
    mouse({
      onClick: click(st.id, { operator: st.n, station: st.id }),
      onMouseEnter: () => {
        setOver({ operator: st.n, station: st.id });
        showStation(st.id);
      },
      onMouseLeave: leave,
    });
  const mouseOperator = (o) =>
    mouse({ onClick: click(o.operator, { operator: o.n }), onMouseEnter: () => setOver({ operator: o.n }), onMouseLeave: () => setOver(null) });
  const hand = still ? "" : " cursor-pointer";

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

  const openId = hint?.station ?? selection?.station;
  const open = openId && !hasBoxes ? openPlace(stationOf(openId), stacks[openId], scene, dx, dy, width, height) : null;
  const label = `U-shaped line: ${model.operators.length} operators, each serving two opposite workstations on a conveyor`;

  const clearing = mouse({ onClick: () => selection && onSelect(null) }); // a click beside every part
  return (
    <>
      <svg aria-hidden="true" width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={`pointer-events-none absolute left-0 top-0 ${still ? "h-auto w-full" : ""}`}>
        <g transform={`translate(${dx} ${dy})`} className={still ? "" : "pointer-events-auto"} {...clearing}>
          {scene.floor.map((s, i) => <Shape key={i} shape={s} floor />)}
          {scene.reach.map((r) => (
            <path
              key={r.station}
              data-build="reach"
              className={fade(keepsOperator(r.n) && keepsStation(stationOf(r.station)))}
              d={`M${r.a}L${r.b}`}
              stroke={INK}
              strokeWidth={scene.mode === "small" ? 2.2 : 1.7}
              strokeDasharray={scene.mode === "small" ? "7 6" : "5 4"}
            />
          ))}
          {scene.belt.map((s, i) => <Shape key={i} shape={s} floor />)}
          {scene.arrows.map((pts, i) => <polygon key={i} data-floor-detail="" points={points(pts)} fill={INK} />)}
        </g>
      </svg>
      {flowing && <PartsFlow path={scene.partPath} unit={scene.unit} dx={dx} dy={dy} />}
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role={still ? "img" : "group"}
        aria-label={label}
        className={`pointer-events-none relative block overflow-visible ${still ? "h-auto w-full" : ""}`}
        data-mode={scene.mode}
      >
        <defs>
          <marker id="line-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto">
            <path d="M0 0L10 5L0 10z" fill={RED} />
          </marker>
        </defs>

        <g aria-hidden="true" className={still ? "" : "pointer-events-auto"} {...clearing}>
          <g transform={`translate(${dx} ${dy})`}>
            {!hasBoxes &&
              scene.stations.map((st) => (
                <text
                  key={st.id}
                  data-floor-detail=""
                  x={st.namePos[0]}
                  y={st.namePos[1] + 4.5}
                  textAnchor="middle"
                  className={`${fade(keepsStation(st))}${hand} font-mono font-bold`}
                  fontSize={scene.nameSize}
                  fill={INK}
                  {...mouseStation(st)}
                >
                  {st.id}
                </text>
              ))}
            {scene.objects.map((o) => {
              if (o.kind === "operator") {
                return (
                  <g key={o.operator} {...buildOf("operator", (s) => s.st.n === o.n)} className={fade(keepsOperator(o.n)) + hand} {...mouseOperator(o)}>
                    <OperatorFigure operator={o} />
                  </g>
                );
              }
              const names = o.parts.map((p) => p.task);
              if (scene.mode === "small") {
                return (
                  <g key={names[0]} {...buildOf("stack", (s) => s.id === names[0])} className={fade(keepsTasks(names)) + hand} {...mouseTask(names[0])}>
                    <TaskStack stack={o} />
                  </g>
                );
              }
              return (
                <g key={o.station} {...buildOf("stack", (s) => s.id === o.station)} className={fade(keepsTasks(names)) + hand} {...mouseStation(stationOf(o.station))}>
                  <StationStack stack={o} selected={task} mouseTask={mouseTask} />
                </g>
              );
            })}
          </g>

          <Entrances scene={scene} dx={dx} dy={dy} width={width} />

          {boxes.map((b) => (
            <g key={b.station.id} {...buildOf("box", (s) => s.st === b.station)} className={fade(keepsStation(b.station)) + hand} {...mouseStation(b.station)}>
              <Leader line={b.leader} />
              <StationBox {...b} blocks={scene.blocks} unit={unit} onTask={mouseTask} />
            </g>
          ))}

          {task !== undefined && parts[task] && (
            <g pointerEvents="none" data-testid="task-lines">
              {before.map((name) => <DependencyLine key={`${name} > ${task}`} from={parts[name]} to={parts[task]} />)}
              {after.map((name) => <DependencyLine key={`${task} > ${name}`} from={parts[task]} to={parts[name]} />)}
            </g>
          )}
        </g>

        {!still && (
          <g>
            {model.operators.map((op) => {
              const figure = scene.objects.find((o) => o.operator === op.label && o.kind === "operator");
              const stations = scene.stations.filter((s) => s.n === op.n);
              const ids = stations.map((s) => s.id);
              return (
                <g key={op.n} data-operator-group={op.label}>
                  {button(op.label, toRect(bounds(figure), dx, dy), {
                    label: `Operator ${op.label}, ${ids.length === 1 ? "workstation" : "workstations"} ${ids.join(" and ")}, load ${pctOf(op)} percent`,
                    pressed: isOperator(selection, op.n),
                    next: { operator: op.n },
                    "data-hub": op.label,
                  })}
                  {stations.map((st) => {
                    const box = boxes.find((b) => b.station === st);
                    return (
                      <g key={st.id}>
                        {button(st.id, box ?? { x: st.namePos[0] + dx - 14, y: st.namePos[1] + dy - 10, w: 28, h: 20 }, {
                          label: `Workstation ${st.id}, operator ${op.label}, ${st.side} side, tasks ${st.tasks.map((t) => t.name).join(", ")}`,
                          pressed: selection?.station === st.id,
                          next: { operator: op.n, station: st.id },
                          onFocus: () => showStation(st.id),
                          "data-station": st.id,
                          "data-side": st.side,
                        })}
                        {st.tasks.map((t) =>
                          button(`task ${t.name}`, parts[t.name].rect, {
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
        )}

        {open && (
          <Grow key={openId} as="g" origin={middleOf(stacks[openId])} from={0.3} aria-hidden="true" data-testid="open-station">
            {open.leader && <Leader line={open.leader} />}
            <StationBox {...open.box} blocks={scene.blocks} unit={unit} active={hint?.task} />
          </Grow>
        )}
      </svg>
      {hint?.task !== undefined && (
        <TaskTooltip
          name={hint.task}
          station={stationOf(hint.station)}
          place={tipPlace(hint, parts[hint.task].rect, boxes.find((b) => b.station.id === hint.station), open, width)}
          relations={relations}
          unit={unit}
        />
      )}
    </>
  );
}

// The box of a station that has no fixed box: in the lower left corner with a line to its stack when there is room under
// the floor, otherwise next to the stack.
function openPlace(station, stack, scene, dx, dy, width, height) {
  const [w, h] = [boxWidth(width), boxHeight(station)];
  const [left, y] = [scene.corners.left, height - 3 - h];
  if (scene.nameSize === 13 && y > left[1] + dy + (w - left[0] - dx) / 2 + 8) {
    const end = [stack.x + stack.w * (station.atEnd ? 0.5 : 0.1), stack.y + stack.h * 0.55];
    return { box: { station, x: 0, y, w, h }, leader: [[Math.min(w, 60), y], end] };
  }
  const x = clamp(stack.x + stack.w / 2 - w / 2, 1, width - w - 1);
  if (stack.y - 8 - h > 0) return { box: { station, x, y: stack.y - 8 - h, w, h } };
  const right = stack.x + stack.w + 10 + w < width;
  return { side: true, box: { station, x: right ? stack.x + stack.w + 10 : stack.x - 10 - w, y: Math.max(1, stack.y + stack.h / 2 - h), w, h } };
}

// The tooltip of a task: under its row in a fixed box, under its stack, or beside the stack when a box is open there.
function tipPlace(hint, part, box, open, width) {
  if (hint.y !== undefined) return { left: clamp(box.x + box.w / 2 - TIP_W / 2, 0, width - TIP_W), top: hint.y };
  if (!open || open.side) return { left: clamp(part.x + part.w / 2 - TIP_W / 2, 0, width - TIP_W), top: part.y + part.h + 6 };
  const right = part.x + part.w + 10;
  return { left: right + TIP_W < width ? right : part.x - 10 - TIP_W, top: part.y };
}

const PENCIL = { fill: "none", stroke: RED, strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" };

// "Parts in" and "Parts out" at the open end, with their arrows.
export function Entrances({ scene, dx = 0, dy = 0, width }) {
  const [inX, inY] = [scene.partsIn[0] + dx, scene.partsIn[1] + dy];
  const [outX, outY] = [scene.partsOut[0] + dx, scene.partsOut[1] + dy];
  // "Parts in" goes above a stack that reaches into it.
  const inLeft = Math.max(0, inX - 110);
  const inside = scene.objects.filter((o) => o.kind === "stack").map((o) => toRect(bounds(o), dx, dy))
    .filter((r) => r.x < inLeft + 96 && r.x + r.w > inLeft && r.y < inY - 34 && r.y + r.h > inY - 60);
  const inTop = Math.min(inY - 38, ...inside.map((r) => r.y - 8));
  const hand = { fill: RED, className: "font-hand font-bold", fontSize: width < 860 ? 27 : 30 };
  return (
    <>
      <g data-entrance={`in,${inX},${inY}`}>
        <text x={inLeft} y={inTop} {...hand}>Parts in</text>
        <path d={pencilArrow(Math.min(Math.max(37, inX - 55), inX - 30), inY - 22, inX + 13, inY + 12, -8)} {...PENCIL} />
      </g>
      <g data-entrance={`out,${outX},${outY}`}>
        <text x={outX - 49} y={outY - 20} textAnchor="end" {...hand}>Parts out</text>
        <path d={pencilArrow(outX + 13, outY + 12, outX - 43, outY - 18, -8)} {...PENCIL} />
      </g>
    </>
  );
}

// A hand-drawn arrow from a to b, bent to one side.
function pencilArrow(ax, ay, bx, by, bend) {
  const length = Math.hypot(bx - ax, by - ay);
  const cx = (ax + bx) / 2 - ((by - ay) / length) * bend;
  const cy = (ay + by) / 2 + ((bx - ax) / length) * bend;
  const angle = Math.atan2(by - cy, bx - cx);
  const wing = (turn) => `${bx - 15 * Math.cos(angle + turn)} ${by - 15 * Math.sin(angle + turn)}`;
  return `M${ax} ${ay}Q${cx} ${cy} ${bx} ${by}M${wing(0.5)}L${bx} ${by}L${wing(-0.5)}`;
}

function Leader({ line }) {
  const [x, y] = line.at(-1);
  return (
    <g pointerEvents="none">
      <polyline points={points(line)} fill="none" stroke={MUTED} strokeWidth="1.5" />
      <circle cx={x} cy={y} r="4.5" fill={PAPER} stroke={INK} strokeWidth="1.6" />
    </g>
  );
}

// Which operator a stack of a small line belongs to: W1 plain, W2 lines, W3 dots, W4 crossed lines.
export function OperatorHatch({ n, points: shape }) {
  if (n === 3) return <path d={dotsPath(shape, 7)} stroke={INK} strokeWidth="2" strokeLinecap="round" />;
  const d = n === 2 ? hatchPath(shape, 7, -50) : n === 4 ? hatchPath(shape, 8, 45) + hatchPath(shape, 8, 135) : null;
  return d && <path d={d} stroke={INK} strokeWidth="1.2" opacity="0.7" />;
}

// floor: a part of the floor or the conveyor, which can glide from the empty line (lib/glideFloor.js).
export function Shape({ shape, floor }) {
  const mark = floor ? { "data-floor": points(shape.points) } : undefined;
  if (shape.type === "line") return <path d={`M${shape.a}L${shape.b}`} stroke={shape.stroke} strokeWidth={shape.sw} />;
  if (shape.fill === "hatch") return <path {...mark} d={hatchPath(shape.points, 7)} stroke={HATCH} strokeWidth="2.2" />;
  return <polygon {...mark} points={points(shape.points)} fill={shape.fill} stroke={shape.stroke} strokeWidth={shape.sw} strokeLinejoin="round" />;
}

// Small line: one task, its name on top.
function TaskStack({ stack }) {
  const [name] = stack.labels;
  const text = shorten(name.text, 4);
  return (
    <>
      {stack.shapes.map((s, i) => (
        <g key={i}>
          <Shape shape={s} />
          {s.face === "left" && <OperatorHatch n={stack.n} points={s.points} />}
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

// Large line: one station, its tasks on top of each other with their names on the side.
function StationStack({ stack, selected, mouseTask }) {
  return (
    <>
      {stack.shapes.map((s, i) => <Shape key={i} shape={s} />)}
      {stack.labels.map((l) => (
        <text key={l.text} x={l.x} y={l.y} dy="0.35em" textAnchor="middle" className="font-mono font-semibold" fontSize={l.size} fill={l.color}>
          {shorten(l.text, Math.max(3, Math.floor(stack.width / (l.size * 0.6))))}
        </text>
      ))}
      {stack.parts.map((p) => (
        <polygon
          key={p.task}
          points={points(p.points)}
          fill="transparent"
          stroke={p.task === selected ? RED : "none"}
          strokeWidth="3"
          strokeLinejoin="round"
          {...mouseTask(p.task)}
        />
      ))}
    </>
  );
}

export function OperatorFigure({ operator: { at, scale, operator, light } }) {
  const [body, name] = light ? [CARD, INK] : [INK, PAPER];
  return (
    <g transform={`translate(${at})`}>
      <g transform={`scale(${scale})`}>
        <ellipse rx="29" ry="14" fill={PAPER} stroke={INK} strokeWidth={1.5 / scale} />
        <path d="M-20 0v-32a20 20 0 0 1 40 0v32a20 9 0 0 1-40 0z" fill={body} stroke={INK} strokeWidth={light ? 1.5 / scale : 0} />
        <circle cy="-58" r="13" fill={PAPER} stroke={INK} strokeWidth={1.6 / scale} />
        <path d="M-18 -61h36M-13.5 -61a13.5 13.5 0 0 1 27 0z" fill={body} stroke={INK} strokeWidth={1.9 / scale} strokeLinejoin="round" strokeLinecap="round" />
      </g>
      <text y={-20 * scale} dy="0.35em" textAnchor="middle" className="font-mono font-bold" fontSize={Math.max(12, 14 * scale)} fill={name}>
        {operator}
      </text>
    </g>
  );
}

// A station: its number, side and operator, then one row per task; small lines add a small block per minute.
// onTask(name, y): the mouse handlers of a task's row. active: the task under the pointer or focus.
function StationBox({ station, x, y, w, h, blocks, unit, onTask, active }) {
  const top = (i) => y + 37 + i * 29;
  const { tasks } = station;
  const shown = tasks.length > BOX_ROWS ? tasks.slice(0, BOX_ROWS - 1) : tasks;
  return (
    <>
      <rect x={x + 0.75} y={y + 0.75} width={w - 1.5} height={h - 1.5} rx="7" fill={CARD} stroke={INK} strokeWidth="1.5" />
      <path d={`M${x} ${y + 30}V${y + 7}a7 7 0 0 1 7 -7H${x + w - 7}a7 7 0 0 1 7 7V${y + 30}z`} fill={INK} />
      <text x={x + 12} y={y + 20} className="font-mono text-[14px] font-bold" fill={PAPER}>{station.id}</text>
      <text x={x + w - 12} y={y + 20} textAnchor="end" className="font-mono text-[13px] font-medium" fill={PAPER}>
        {station.side}, {station.operator}
      </text>
      {shown.map((t, i) => {
        const time = formatDuration(t.time, unit);
        const nameRoom = w - 33 - time.length * 8.1 - (blocks ? Math.min(44, t.time * 11) : 0);
        const name = shorten(t.name, Math.max(3, Math.floor(nameRoom / 10)));
        const timeX = x + 12 + Math.max(25, name.length * 10 + 9);
        const room = x + w - 12 - (timeX + time.length * 8.1 + 8);
        const pitch = Math.min(11, room / t.time);
        return (
          <g key={t.name} {...onTask?.(t.name, top(i) + 31)}>
            <rect x={x + 2} y={top(i)} width={w - 4} height="29" rx="5" fill={t.name === active && tasks.length > 1 ? HATCH : "transparent"} />
            <text x={x + 12} y={top(i) + 20} className="font-serif text-[18px] font-semibold" fill={INK}>{name}</text>
            <text x={timeX} y={top(i) + 19} className="font-mono text-[13.5px] font-medium" fill={INK}>{time}</text>
            {blocks &&
              Array.from({ length: t.time }, (_, k) => (
                <rect key={k} x={x + w - 12 - (k + 1) * pitch + pitch * 0.18} y={top(i) + 7.5} width={pitch * 0.82} height="14" fill={INK} />
              ))}
          </g>
        );
      })}
      {shown.length < tasks.length && (
        <text x={x + 12} y={top(shown.length) + 19} className="font-mono text-[13px] font-medium" fill={MUTED}>
          and {tasks.length - shown.length} more
        </text>
      )}
    </>
  );
}

function DependencyLine({ from, to }) {
  if (!from || !to) return null;
  const [[ax, ay], [bx, by]] = [from.at, to.at];
  const d = `M${ax} ${ay}Q${(ax + bx) / 2} ${Math.min(ay, by) - 60} ${bx} ${by}`;
  return (
    <>
      <path className="pencil-line" pathLength="1" d={d} fill="none" stroke={RED} strokeWidth="3" strokeLinecap="round" />
      <path className="pencil-head" d={d} fill="none" strokeWidth="3" markerEnd="url(#line-arrow)" />
    </>
  );
}

function TaskTooltip({ name, station, place, relations, unit }) {
  const task = station.tasks.find((t) => t.name === name);
  const rows = [
    ["Time", formatDuration(task.time, unit)],
    ["Side", station.side === "front" ? "Front" : "Back"],
    ["Workstation", station.id],
    ["Operator", station.operator],
    ...(relations
      ? [
          ["Predecessors", listWords(relations.predecessors[name])],
          ["Successors", listWords(relations.successors[name])],
        ]
      : []),
  ];
  return (
    <div
      id="line-tooltip"
      role="tooltip"
      className="pointer-events-none absolute z-10 rounded-station border-[1.5px] border-ink bg-card px-3 py-2 font-mono text-[13px] font-medium leading-5"
      style={{ ...place, width: TIP_W }}
      data-testid="task-tooltip"
    >
      <p className="break-words font-serif text-[18px] font-semibold leading-6">Task {name}</p>
      {rows.map(([label, value]) => (
        <p key={label} className="flex justify-between gap-3">
          <span className="text-ink-muted">{label}</span>
          <span className="min-w-0 break-words text-right font-bold">{value}</span>
        </p>
      ))}
    </div>
  );
}

// The 3D line drawing: pure geometry, no React and no DOM. From docs/design-v2/reference/lineScene.js, but it reads
// the run model (src/lib/runModel.js), never the raw result. components/line/LineScene.jsx draws what it returns.
// World axes: x runs along the line away from the open end, y from the back arm to the front arm, z is up (px).
//
//   const scene = buildScene(model, { width, unit })
//   scene.stations  [{ id: "S1", n: 1, operator: "W1", side: "front"|"back", tasks: [{ name, time }], namePos }]
//   scene.floor, reach, belt, arrows    drawn first, in this order
//   scene.objects   stacks and operators, sorted back to front; a stack's parts are its tasks: { task, points, at }
//   scene.partPath  where parts ride on the conveyor (components/line/PartsFlow.jsx)
//   scene.blocks    true when a stack is cut into one block per minute
// Colours by their token (src/styles/tokens.css), so the PDF report can draw the same line on white.
export const INK = 'var(--ink)', PAPER = 'var(--paper)', CARD = 'var(--card)', FLOOR = 'var(--floor)', FLOOR_EDGE = 'var(--floor-edge)',
  HATCH = 'var(--hatch)', RED = 'var(--red)', MUTED = 'var(--ink-muted)';

/** Which drawing to use. Small = one stack per task. Large = one stack per station. */
export const sceneMode = (model) => (model.taskCount <= 8 && model.operators.length <= 4 ? 'small' : 'large');
const endOperators = (N) => Math.max(1, Math.min(N, Math.ceil(N / 6)));   // operators at the closed end
/** A long line takes the full width of the page; the others leave room for the receipt beside them. */
export const isWide = (model) => sceneMode(model) === 'large' && model.operators.length - endOperators(model.operators.length) > 8;
export const designWidth = (model) => (isWide(model) ? 1320 : 900);
/** On screen a drawing grows with the page up to this width; then it stays in the middle, so it still fits the window's height. */
export const screenWidth = (model, room) => Math.min(room, isWide(model) ? 1600 : sceneMode(model) === 'small' ? 1200 : 1100);

/** One operator (W) has a front box and/or a back box (S). Boxes are numbered along the U: every front box in
 *  operator order, then every back box in reverse order (the numbers the app has always used). */
export function toStations(operators) {
  const N = operators.length;
  const endCount = endOperators(N);
  const out = [];
  const add = (op, row, side) => {
    if (op[side].length) out.push({ n: op.n, operator: op.label, row, side, atEnd: row >= N - endCount, tasks: op[side] });
  };
  operators.forEach((op, row) => add(op, row, 'front'));
  for (let row = N - 1; row >= 0; row--) add(operators[row], row, 'back');
  out.forEach((s, i) => { s.id = `S${i + 1}`; });
  return { stations: out, endCount, rows: N - endCount };
}

const grid = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);

// The empty floor with the conveyor, and the helpers to draw on it. c: pixels per unit; oy: where the back corner is.
function ground({ c, oy, Bx, Ly, mx, my }) {
  const cy = c / 2, bz = 0.4 * c, ox = (Ly + my + 0.8) * c + 4;
  const P = (x, y, z = 0) => [ox + (x - y) * c, oy + (x + y) * cy - z];
  const poly = (pts, fill, extra = {}) => ({ type: 'poly', points: pts.map((p) => P(...p)), fill, stroke: INK, sw: 1.5, ...extra });
  const line = (a, b, extra = {}) => ({ type: 'line', a: P(...a), b: P(...b), stroke: INK, sw: 1.5, ...extra });
  const faces = (x, y, z, w, d, h) => ({
    top: [[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]],
    left: [[x, y + d, z + h], [x + w, y + d, z + h], [x + w, y + d, z], [x, y + d, z]],
    right: [[x + w, y, z + h], [x + w, y + d, z + h], [x + w, y + d, z], [x + w, y, z]],
  });
  const floor = [], belt = [];
  const f = faces(-0.8, -0.8, -0.3 * c, Bx + 1 + mx + 0.8, Ly + my + 0.8, 0.3 * c);
  floor.push(poly(f.left, FLOOR_EDGE), poly(f.right, INK), poly(f.top, FLOOR));
  const slab = (x, y, w, d) => { const s = faces(x, y, 0, w, d, bz); belt.push(poly(s.top, PAPER), poly(s.top, 'hatch', { sw: 0 }), poly(s.left, PAPER), poly(s.right, INK)); };
  slab(-0.3, 0, Bx + 1.3, 1); slab(Bx, 1, 1, Ly - 2); slab(-0.3, Ly - 1, Bx + 1.3, 1);
  // The floor's corners on screen: open end, left, right and the lowest one (with the slab's thickness).
  const corners = { top: P(-0.8, -0.8), left: P(-0.8, Ly + my, -0.3 * c), right: P(Bx + 1 + mx, -0.8, -0.3 * c), bottom: P(Bx + 1 + mx, Ly + my, -0.3 * c) };
  return { P, bz, poly, line, faces, floor, belt, corners };
}

/** The line before it has a result: the empty conveyor, and the first `shown` of `count` white operators (count is the
 *  line's minimum; docs/design-v2/screens/05-running). The places do not move while more operators come in. */
export function emptyScene({ width, count = 0, shown = 0 }) {
  const Bx = 9, Ly = 8, m = 0.8;
  const c = (width - 8) / (Bx + Ly + 1 + 4 * m);
  const { P, bz, floor, belt, corners } = ground({ c, oy: 70, Bx, Ly, mx: m, my: m });
  const perRow = count <= 7 ? 7 : 9, rows = Math.max(1, Math.ceil(count / perRow));
  const stepX = Math.min(3.2, 6.6 / Math.max(1, Math.min(count, perRow) - 1)), stepY = Math.min(1.7, 4.4 / Math.max(1, rows - 1));
  const scale = (count <= 3 ? 1 : count <= 7 ? 0.75 : 0.6) * Math.max(0.8, Math.min(1, c / 38));
  const objects = Array.from({ length: Math.min(shown, count) }, (_, i) => {
    const x = 1 + (i % perRow) * stepX, y = 4 + (Math.floor(i / perRow) - (rows - 1) / 2) * stepY;
    return { kind: 'operator', n: i + 1, operator: `W${i + 1}`, depth: x + y, at: P(x, y), scale, light: true };
  }).sort((a, b) => a.depth - b.depth);
  return { mode: 'small', width, height: Math.ceil(corners.bottom[1] + 8), floor, belt, objects, partsIn: P(-0.45, Ly - 0.5, bz), partsOut: P(-0.45, 0.5, bz) };
}

/** What two lines need to be drawn at the same scale (Compare): the smaller floor square, and one height per minute.
 *  widths: the width each of them has. null when they are drawn in different ways, one small and one large. */
export function sharedScale(models, widths, unit) {
  if (sceneMode(models[0]) !== sceneMode(models[1])) return null;
  const scenes = models.map((model, i) => buildScene(model, { width: widths[i], unit }));
  return { cell: Math.min(...scenes.map((s) => s.unit)), cycle: Math.max(...models.map((m) => m.cycleTime)), blocks: scenes.every((s) => s.blocks) };
}

export function buildScene(model, { width, unit = 'min', shared } = {}) {
  const mode = sceneMode(model), C = model.cycleTime;
  const { stations, endCount, rows } = toStations(model.operators);
  const small = mode === 'small';
  const end = stations.filter((s) => s.atEnd);
  const endSlots = small ? end.reduce((a, s) => a + s.tasks.length, 0) : end.length;
  const Ly = small ? 8 : Math.max(8, endSlots * 0.95 + 2.1);   // many stations at the closed end need a wider U
  // One block per minute: only for whole minutes and a short cycle, and not when the run is shown in seconds.
  const blocks = shared?.blocks !== false && small && unit === 'min' && C <= 12 && stations.every((s) => s.tasks.every((t) => Number.isInteger(t.time)));
  // ---- layout along the line
  const slots = [];                                  // x of each operator row (small lines need room for one stack per task)
  let sx, rowX = 0.5, gap, dop;
  if (small) {
    const need = Array.from({ length: rows }, (_, r) => Math.max(1, ...stations.filter((s) => !s.atEnd && s.row === r).map((s) => s.tasks.length)));
    const total = need.reduce((a, b) => a + b * 1.25 + 0.9, 0), k = Math.min(1.35, 7.6 / total);
    let x = 1.1; need.forEach((m) => { slots.push([x, k]); x += (m * 1.25 + 0.9) * k; });
    gap = 0; dop = 1.9;
  } else {
    sx = rows <= 6 ? 1.5 : rows <= 12 ? 1.25 : 1; gap = endCount <= 2 ? 2.4 : 4.2; dop = endCount <= 2 ? 0.92 : 2.4;
    if (rows > 8) rowX = 1.1;                        // leaves room for "Parts in"
    for (let r = 0; r < rows; r++) slots.push([rowX + r * sx, 1]);
  }
  const Bx = small ? 9 : rowX + rows * sx + gap;     // x of the closed end
  const named = small && stations.length > 4;        // station names on the floor need a wider floor
  const mx = named ? 1.5 : small ? 0.8 : 2.3, my = named ? 1.5 : small ? 0.8 : 1.3;   // floor margin past the closed end and the front arm
  const extent = Bx + 1 + mx + 0.8 + Ly + my + 0.8;
  const W = small ? width : Math.max(width, extent * 22 + 8);   // names stay readable: a very long line gets wider than the page
  const c = Math.min((W - 8) / extent, shared?.cell ?? Infinity), tallest = shared?.cycle ?? C;
  const fullH = (C / tallest) * (small ? (blocks ? Math.min(21 * tallest, 175) : 168) * Math.min(1, c / 38) : (rows <= 6 && !shared ? 3.1 : 2.91) * c);   // height of a full cycle
  const tallestBack = Math.max(40, ...stations.filter((s) => s.side === 'back' && !s.atEnd).map((s) => (small ? Math.max(...s.tasks.map((t) => t.time)) : s.tasks.reduce((a, t) => a + t.time, 0)) / C * fullH));
  const oy = tallestBack + 44;
  const { P, bz, poly, line, faces, floor, belt, corners } = ground({ c, oy, Bx, Ly, mx, my });
  const H = Math.ceil(P(Bx + 1 + mx, Ly + my)[1] + 0.35 * c + 6);
  const objects = [];

  // ---- closed end positions, front boxes first (nearest the front arm), then back boxes
  const step = Math.min(small ? 1.05 : endCount <= 2 ? 2.9 : 1.5, (Ly - 2.1) / Math.max(1, endSlots));
  const endY = (i) => (Ly + step * (endSlots - 1)) / 2 - 0.5 - i * step;

  const cells = [];                                  // the floor squares that have a stack
  const home = {};                                   // where each operator stands
  const tower = (st, x, y, tasks, atEnd, single) => {
    const w = 0.84, X = x + 0.08, Y = y + 0.08;
    let z = bz; const total = tasks.reduce((a, t) => a + t.time, 0), h = total / C * fullH, s = faces(X, Y, bz, w, w, h);
    const shapes = [poly(s.left, PAPER, { face: 'left' }), poly(s.right, INK, { face: 'right' }), poly(s.top, '#FFFFFF', { face: 'top' })], text = [], parts = [];
    const cut = (zz) => { shapes.push(line([X, Y + w, zz], [X + w, Y + w, zz]), line([X + w, Y + w, zz], [X + w, Y, zz], { stroke: PAPER })); };
    if (single) {                                    // small line: one block per minute, name on top
      if (blocks) for (let i = 1; i < tasks[0].time; i++) cut(bz + (i / C) * fullH);
      const [px, py] = P(X + w / 2, Y + w / 2, bz + h); text.push({ x: px, y: py, text: tasks[0].name, size: c * 0.55, font: 'serif' });
      parts.push({ task: tasks[0].name, points: [...s.top, ...s.left, ...s.right].map((p) => P(...p)), at: [px, py + 6 - c * 0.42] });
    } else {
      tasks.forEach((t, i) => {
        const hh = t.time / C * fullH; if (i) cut(z);
        const [px, py] = atEnd ? P(X + w, Y + w / 2, z + hh / 2) : P(X + w / 2, Y + w, z + hh / 2);
        text.push({ x: px, y: py, text: t.name, room: hh, size: c > 34 ? 14 : c > 28 ? 13 : 12, font: 'mono', color: atEnd ? PAPER : INK });
        const slab = [[X, Y + w, z + hh], [X + w, Y + w, z + hh], [X + w, Y, z + hh], [X + w, Y, z], [X + w, Y + w, z], [X, Y + w, z]];
        parts.push({ task: t.name, points: slab.map((p) => P(...p)), at: [px, py] }); z += hh;
      });
      // Names never print over each other: the thicker blocks keep theirs, the box has them all. At a shared scale blocks can
      // be much thinner than their name; those have none.
      const kept = [];
      [...text].sort((a, b) => b.room - a.room).forEach((l) => { if (kept.every((k) => Math.abs(k.y - l.y) >= l.size + 1) && (!shared || l.room >= l.size - 2)) kept.push(l); });
      text.splice(0, text.length, ...kept);
    }
    cells.push([x, y]);
    objects.push({ kind: 'stack', n: st.n, side: st.side, operator: st.operator, station: st.id, parts, width: w * c, depth: x + y + 1, shapes, labels: text });
    return { x: X + w / 2, y: Y + w / 2, z: bz + h };
  };

  let slot = 0;
  stations.forEach((st) => {
    const put = (x, y, tasks, single) => tower(st, x, y, tasks, st.atEnd, single);
    let anchor, name;
    if (st.atEnd) {
      if (small) { const ys = st.tasks.map((t) => { const y = endY(slot++); anchor = put(Bx, y, [t], true); return y; }), y = ys.reduce((a, b) => a + b, 0) / ys.length + 0.5; name = [Bx + 1.68, ys[0] + 0.5]; home[st.operator] ??= [Bx - dop, y]; st.reach = [[Bx - 0.05, y]]; }
      else { const y = endY(slot++); anchor = put(Bx, y, st.tasks); name = [Bx + 1.68, y + 0.5]; home[st.operator] ??= [Bx - dop, y + 0.5]; st.reach = [[Bx - 0.05, y + 0.5]]; }
    } else {
      const [x0, k] = slots[st.row], y = st.side === 'front' ? Ly - 1 : 0;
      if (small) st.tasks.forEach((t, i) => { anchor = put(x0 + i * 1.25 * k, y, [t], true); }); else anchor = put(x0, y, st.tasks);
      const mid = x0 + (small ? (st.tasks.length - 1) * 1.25 * k : 0) / 2 + 0.5;
      name = st.side === 'front' ? [mid, Ly + 0.72] : [mid + (small ? 0.65 : 0), 1.62];   // small: beside the reach line
      home[st.operator] ??= [mid, small ? 2.6 + st.row * 1.5 : Ly / 2];
      st.reach = [[mid, st.side === 'front' ? Ly - 1.05 : small ? 1.1 : 2.15]];
    }
    st.anchor = P(anchor.x, anchor.y + 0.42, bz + (anchor.z - bz) / 2);
    st.nameAt = name; st.namePos = P(...name);
  });

  const scale = small ? c / 38 : rows <= 6 ? 0.9 * c / 37.2 : Math.max(c < 23 ? 0.55 : 0.6, (c / 38) * 0.8);   // of an operator
  // an operator steps aside when another one stands there or a stack in front hides the name
  {
    const k = scale, near = small ? [58, 64] : [38, 60], placed = [], fronts = objects.map((o) => ({ ...bounds(o), depth: o.depth }));
    const names = small ? [] : stations.map((s) => s.namePos);
    const across = small ? [0, -0.8, 0.8, -1.6, 1.6] : [0, -0.5, 0.5, -1, 1, -1.5, 1.5, -2, -2.5, -3];
    const along = small ? [0, -0.8, 0.8, -1.6, 1.6, -2.4, 2.4, -3.2, 3.2] : [0, -0.5, 0.5, -1, 1, -1.5, 1.5, -2, 2, -2.5, 2.5, -3, 3, -4, 4];
    const spots = along.flatMap((dy) => across.map((dx) => [dx, dy]))
      .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    const moreSpots = grid(-6, 1.5, 0.25).flatMap((dx) => grid(-4, 4, 0.25).map((dy) => [dx, dy])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    model.operators.forEach((op, row) => {
      const [x0, y0] = home[op.label], inRow = !small && row < rows;   // operators in the row only step back a little
      const free = ([x, y]) => placed.every((o) => { const p = P(x, y), q = P(...o); return Math.abs(p[0] - q[0]) >= near[0] * k || Math.abs(p[1] - q[1]) >= near[1] * k; });
      const clear = ([x, y]) => names.every((q) => { const p = P(x, y); return Math.abs(p[0] - q[0]) >= 20 * k + 12 || q[1] > p[1] + 14 || q[1] < p[1] - 74 * k - 6; });
      const seen = ([x, y]) => { const [px, py] = P(x, y); return fronts.every((f) => f.depth <= x + y || px + 15 < f.x0 || px - 15 > f.x1 || py - (small ? 14 : 20) * k < f.y0 || py - (small ? 28 : 48) * k > f.y1); };
      const shows = ([x, y]) => { const [px, py] = P(x, y); return fronts.every((f) => f.depth <= x + y || px + 10 < f.x0 || px - 10 > f.x1 || py - 14 * k < f.y0 + Math.max(0, Math.abs(px - (f.x0 + f.x1) / 2) - 10) / 2); };
      const onFloor = (list) => list.map(([dx, dy]) => [x0 + dx, y0 + dy]).filter(([x, y]) => x >= 1 && x <= Bx - 0.9 && y >= 1.7 && y <= Ly - 1.8);
      const all = onFloor(spots), good = (p) => free(p) && clear(p) && seen(p);
      const back = inRow && [0, -0.15, -0.3, -0.45].map((dy) => [x0, y0 + dy]).find((p) => shows(p) && clear(p));
      const spot = inRow ? back || [x0, y0] : all.find(good) ?? (small ? undefined : onFloor(moreSpots).find(good)) ?? all.find((p) => free(p) && seen(p)) ?? all.find(free) ?? [x0, y0];
      home[op.label] = spot; placed.push(spot);
    });
  }

  model.operators.forEach((op) => {
    const [x, y] = home[op.label], [px, py] = P(x, y);
    objects.push({ kind: 'operator', n: op.n, operator: op.label, depth: x + y, at: [px, py], scale, light: !small && op.isHighIdle });
  });
  if (!small || named) clearNames(stations, objects, { P, size: small || rows <= 6 ? 13 : 12, small, Bx, Ly, mx, my });
  const reach = stations.flatMap((st) => st.reach.map((to) => ({ operator: st.operator, n: st.n, station: st.id, a: P(...home[st.operator]), b: P(...to) })));
  objects.sort((a, b) => a.depth - b.depth);

  // Arrows on the conveyor, in the direction of the parts; left out where a stack covers them.
  const arrow = (x, y, dx, dy) => {
    if (cells.some(([a, b]) => Math.abs(a + 0.5 - x) < 0.85 && Math.abs(b + 0.5 - y) < 0.85)) return [];
    return [[[x + dx * 0.3, y + dy * 0.3], [x - dx * 0.3 - dy * 0.27, y - dy * 0.3 + dx * 0.27], [x - dx * 0.3 + dy * 0.27, y - dy * 0.3 - dx * 0.27]].map(([a, b]) => P(a, b, bz))];
  };
  const arrows = !small ? [] : [
    ...arrow(0.4, Ly - 0.5, 1, 0), ...arrow(Bx - 0.9, Ly - 0.5, 1, 0),
    ...arrow(Bx + 0.5, Ly - 1.6, 0, -1), ...arrow(Bx + 0.5, 1.5, 0, -1),
    ...arrow(Bx / 2 + 0.6, 0.5, -1, 0), ...arrow(0.4, 0.5, -1, 0),
  ];
  // The way of a part, in the middle of the conveyor.
  const partPath = [P(-0.6, Ly - 0.5, bz), P(Bx + 0.5, Ly - 0.5, bz), P(Bx + 0.5, 0.5, bz), P(-0.6, 0.5, bz)];
  return { mode, blocks, partPath, nameSize: small || rows <= 6 ? 13 : 12, width: shared ? c * extent + 8 : W, height: H, unit: c, floor, belt, arrows, corners, reach, objects, stations, partsIn: P(-0.45, Ly - 0.5, bz), partsOut: P(-0.45, 0.5, bz) };
}

/** Moves a station's name when an operator, a stack or another name would cover it: to the nearest free place on the floor
 *  beside its station. */
function clearNames(stations, objects, { P, size, small, Bx, Ly, mx, my }) {
  const covers = objects.flatMap((o) => {
    if (o.kind === 'stack') return o.shapes.filter((s) => s.points).map((s) => (x, y) => inside(s.points, x, y));
    const [ox, oy] = o.at, k = o.scale;              // hat, body and base, as OperatorFigure draws them
    return [(x, y) => Math.abs(x - ox) < 19 * k + 1 && y > oy - 75 * k && y < oy - 44 * k,
      (x, y) => Math.abs(x - ox) < 20 * k + 1 && y > oy - 53 * k && y < oy + 9 * k,
      (x, y) => ((x - ox) / (29 * k + 1)) ** 2 + ((y - oy) / (14 * k + 1)) ** 2 < 1];
  });
  const half = (st) => st.id.length * size * 0.3, h = size * 0.38;
  const free = (st, [x, y]) => {
    const w = half(st);
    if (stations.some((o) => o !== st && Math.abs(o.namePos[0] - x) < half(o) + w && Math.abs(o.namePos[1] - y) < size * 0.85)) return false;
    return ![-1, -0.5, 0, 0.5, 1].some((i) => [-1, 0, 1].some((j) => covers.some((hit) => hit(x + i * w, y + j * h))));
  };
  const steps = [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8, 1, -1, 1.3, -1.3, 1.6, -1.6, 2, -2];
  // On a large line never half a place or more to the left or right on screen, so the names keep their order.
  const moves = steps.flatMap((x) => steps.map((y) => [x, y])).filter(([x, y]) => small || Math.abs(x - y) < 0.5).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  const first = stations.map((st) => st.namePos);
  let order = stations, best = null;
  for (let round = 0; round < 4; round++) {          // a name without a place chooses first in the next round; the best round counts
    stations.forEach((st, i) => { st.namePos = first[i]; });
    const stuck = order.filter((st) => {
      if (free(st, st.namePos)) return false;
      const [x0, y0] = st.nameAt;
      const onFloor = ([x, y]) => (st.atEnd ? x > Bx + 1.4 && x < Bx + 0.7 + mx && y > 0 && y < Ly
        : st.side === 'front' ? y > Ly + 0.4 && y < Ly + my - 0.3 && x > -0.3 : y > 1.35 && y < Ly - 1.4 && x > 0 && x < Bx - 0.4);
      const spot = moves.map(([x, y]) => [x0 + x, y0 + y]).find((at) => onFloor(at) && free(st, P(...at)));
      if (spot) st.namePos = P(...spot);
      return !spot;
    });
    if (!best || stuck.length < best.stuck) best = { stuck: stuck.length, places: stations.map((st) => st.namePos) };
    if (!stuck.length) break;
    order = [...stuck, ...order.filter((st) => !stuck.includes(st))];
  }
  stations.forEach((st, i) => { st.namePos = best.places[i]; });
}

const inside = (pts, x, y) => pts.reduce((yes, [ax, ay], i) => {
  const [bx, by] = pts[(i + 1) % pts.length];
  return ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax) ? !yes : yes;
}, false);

/** The box around a stack, a task's part of it or an operator on screen: { x0, y0, x1, y1 }. */
export function bounds(object) {
  if (object.kind === 'operator') {
    const [x, y] = object.at, k = object.scale;
    return { x0: x - 29 * k, y0: y - 74 * k, x1: x + 29 * k, y1: y + 14 * k };
  }
  const pts = object.points ?? object.shapes.flatMap((s) => s.points ?? []);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

export const boxWidth = (width) => (width < 860 ? 170 : 196);
export const BOX_ROWS = 9;                            // more tasks than this: the last row says how many
export const boxHeight = (station) => 45 + 29 * Math.min(BOX_ROWS, station.tasks.length);

/** Places the scene in a drawing of this width. Small lines with 4 stations or fewer: a box in each corner, with a line
 *  to its stack. head, corner and foot: { w, h } of what the page puts in the upper left, upper right and lower left corner.
 *  Returns the boxes, how far to move the scene ({ dx, dy }) so nothing is covered, and the drawing's height. */
export function placeBoxes(scene, width, { head, corner: card, foot } = {}) {
  const dx = (width - scene.width) / 2, BOX_W = boxWidth(width);
  const top = Math.min(...scene.objects.map((o) => bounds(o).y0));
  let dy = Math.max(48 - top, 70 - scene.corners.top[1], 49 - scene.partsOut[1]);
  const showBoxes = scene.mode === 'small' && scene.stations.length <= 4;
  const stacks = scene.objects.filter((o) => o.kind === 'stack').map((o) => ({ ...bounds(o), station: o.station }));
  const stacksOf = (st) => stacks.filter((s) => s.station === st.id);
  // Whether a stack in front (later in the list) covers this point of the scene.
  const covered = (stack, x, y) => stacks.slice(stacks.indexOf(stack) + 1).some((s) => x > s.x0 && x < s.x1 && y > s.y0 + 8 && y < s.y1);

  const corners = [[0, 0], [width, 0], [0, scene.height], [width, scene.height]];
  let best = null;                                   // the corners that give the shortest lines
  const pick = (i, used, sum) => {
    if (best && sum >= best.sum) return;
    if (i === scene.stations.length) { best = { sum, used }; return; }
    const b = stacksOf(scene.stations[i])[0], x = (b.x0 + b.x1) / 2 + dx, y = (b.y0 + b.y1) / 2 + dy;
    corners.forEach(([cx, cy], k) => { if (!used.includes(k)) pick(i + 1, [...used, k], sum + Math.hypot(cx - x, cy - y)); });
  };
  if (showBoxes) pick(0, [], 0);
  const boxes = showBoxes
    ? scene.stations.map((station, i) => {
        const corner = best.used[i], right = corner % 2 === 1;
        return { station, right, low: corner > 1, x: right ? width - BOX_W : 0, y: 14, w: BOX_W, h: boxHeight(station) };
      })
    : [];

  // Upper boxes: move the scene down until nothing is under them.
  const { left, right, bottom } = scene.corners;
  const things = [...scene.objects.map(bounds), { x0: -dx, x1: 86 - dx, y0: scene.partsIn[1] - 63 },
    { x0: scene.partsOut[0] - 146, x1: scene.partsOut[0] - 48, y0: scene.partsOut[1] - 45 }];   // the handwriting
  for (const b of boxes.filter((b) => !b.low)) {
    const clear = b.y + b.h + 12;
    for (const o of things) if (o.x1 + dx > b.x - 6 && o.x0 + dx < b.x + b.w + 6) dy = Math.max(dy, clear - o.y0);
    const edge = b.right ? b.x : b.x + b.w;
    dy = Math.max(dy, clear - (scene.corners.top[1] + Math.abs(edge - dx - scene.corners.top[0]) / 2));
  }
  if (card) {
    const clear = card.h + 14, edge = width - card.w;
    for (const o of things) if (o.x1 + dx > edge - 12) dy = Math.max(dy, clear - o.y0);
    dy = Math.max(dy, clear - (scene.corners.top[1] + Math.abs(edge - dx - scene.corners.top[0]) / 2));
  }
  if (head) {
    const clear = head.h + 20;
    for (const o of things) if (o.x0 + dx < head.w + 12) dy = Math.max(dy, clear - o.y0);
    dy = Math.max(dy, clear - scene.corners.top[1] - Math.max(0, scene.corners.top[0] + dx - head.w) / 2);
  }
  // Lower boxes: below the floor's edge.
  let height = bottom[1] + dy + 14;
  if (foot) height = Math.max(height, left[1] + (foot.w - left[0] - dx) / 2 + dy + 26 + foot.h);
  for (const b of boxes.filter((b) => b.low)) {
    const edge = b.right ? right[1] + (right[0] + dx - b.x) / 2 : left[1] + (b.x + b.w - left[0] - dx) / 2;
    height = Math.max(height, edge + dy + 40 + b.h + 3);
  }
  height = Math.ceil(height);
  for (const b of boxes) {
    if (b.low) b.y = height - 3 - b.h;
    const from = b.low ? [b.right ? b.x : b.x + b.w, b.y + 28] : b.right ? [b.x, b.y + 46] : [b.x + (width < 860 ? 84 : 160), b.y + b.h];   // between "Parts in" and "Parts out"
    // The nearest stack of the station; the point is on its light side, or on the dark side for the upper right box.
    const ends = stacksOf(b.station).map((s) => {
      const mid = (s.x0 + s.x1) / 2, y = (s.y0 + s.y1) / 2, light = [(s.x0 + mid) / 2, y], dark = [(s.x1 + mid) / 2, y];
      const spots = [b.low ? light : b.right ? dark : [s.x0, y], light, dark, [mid, s.y0 + 6]];
      const [x, spotY] = spots.find((p) => !covered(s, ...p)) ?? spots[0];
      return [x + dx, spotY + dy];
    });
    const end = ends.reduce((a, p) => (Math.hypot(p[0] - from[0], p[1] - from[1]) < Math.hypot(a[0] - from[0], a[1] - from[1]) ? p : a));
    const room = b.low || b.right ? Math.min(b.low ? 48 : 64, Math.abs(end[0] - from[0]) / 2) : Math.min(44, Math.max(0, end[1] - from[1]) / 2);
    const elbow = b.low || b.right ? [from[0] + (b.right ? -room : room), from[1]] : [from[0], from[1] + room];
    b.leader = [from, elbow, end];
  }
  return { boxes, dx, dy, height };
}

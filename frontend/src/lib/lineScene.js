// The 3D line drawing: pure geometry, no React and no DOM. From docs/design-v2/reference/lineScene.js, but it reads
// the run model (src/lib/runModel.js), never the raw result. components/line/LineScene.jsx draws what it returns.
// World axes: x runs along the line away from the open end, y from the back arm to the front arm, z is up (px).
//
//   const scene = buildScene(model, { width, unit })
//   scene.stations  [{ id: "S1", n: 1, operator: "W1", side: "front"|"back", tasks: [{ name, time }], namePos }]
//   scene.floor, reach, belt, arrows    drawn first, in this order
//   scene.objects   stacks and operators, sorted back to front
//   scene.blocks    true when a stack is cut into one block per minute
export const INK = '#1D2B4A', PAPER = '#FAF6EA', CARD = '#FFFDF6', FLOOR = '#F2EBD8', FLOOR_EDGE = '#EFE8D3',
  HATCH = '#CFC6AC', RED = '#B8371F', MUTED = '#4F5A74';

/** Which drawing to use. Small = one stack per task. Large = one stack per station. */
export const sceneMode = (model) => (model.taskCount <= 8 && model.operators.length <= 4 ? 'small' : 'large');

/** One operator (W) has a front box and/or a back box (S). Boxes are numbered along the U: every front box in
 *  operator order, then every back box in reverse order (as src/lib/uLayout.js). */
export function toStations(operators) {
  const N = operators.length;
  const endCount = Math.max(1, Math.min(N, Math.ceil(N / 6)));       // operators at the closed end
  const out = [];
  const add = (op, row, side) => {
    if (op[side].length) out.push({ n: op.n, operator: op.label, row, side, atEnd: row >= N - endCount, tasks: op[side] });
  };
  operators.forEach((op, row) => add(op, row, 'front'));
  for (let row = N - 1; row >= 0; row--) add(operators[row], row, 'back');
  out.forEach((s, i) => { s.id = `S${i + 1}`; });
  return { stations: out, endCount, rows: N - endCount };
}

export function buildScene(model, { width, unit = 'min' } = {}) {
  const mode = sceneMode(model), C = model.cycleTime;
  const { stations, endCount, rows } = toStations(model.operators);
  const small = mode === 'small', Ly = 8;
  // One block per minute: only for whole minutes and a short cycle, and not when the run is shown in seconds.
  const blocks = small && unit === 'min' && C <= 12 && stations.every((s) => s.tasks.every((t) => Number.isInteger(t.time)));
  const W = width ?? (rows > 8 ? 1320 : 900);
  // ---- layout along the line
  const slots = [];                                  // x of each operator row (small lines need room for one stack per task)
  let sx, rowX = 0.5, gap, dop;
  if (small) {
    const need = Array.from({ length: rows }, (_, r) => Math.max(1, ...stations.filter((s) => !s.atEnd && s.row === r).map((s) => s.tasks.length)));
    const total = need.reduce((a, b) => a + b * 1.25 + 0.9, 0), k = Math.min(1.35, 7.6 / total);
    let x = 1.1; need.forEach((m) => { slots.push([x, k]); x += (m * 1.25 + 0.9) * k; });
    gap = 0; dop = 1.9;
  } else {
    sx = rows <= 6 ? 1.5 : rows <= 12 ? 1.25 : 1; gap = endCount <= 2 ? 2.4 : 3.4; dop = endCount <= 2 ? 0.92 : 2.4;
    for (let r = 0; r < rows; r++) slots.push([rowX + r * sx, 1]);
  }
  const Bx = small ? 9 : rowX + rows * sx + gap;     // x of the closed end
  const named = small && stations.length > 4;        // station names on the floor need a wider floor
  const mx = named ? 1.5 : small ? 0.8 : 2.3, my = named ? 1.5 : small ? 0.8 : 1.3;   // floor margin past the closed end and the front arm
  const c = (W - 8) / (Bx + 1 + mx + 0.8 + Ly + my + 0.8), cy = c / 2;
  const fullH = small ? (blocks ? Math.min(21 * C, 175) : 168) * Math.min(1, c / 38) : rows <= 6 ? 122 : 90;   // height of a full cycle
  const bz = 0.4 * c, ox = (Ly + my + 0.8) * c + 4;
  const tallestBack = Math.max(40, ...stations.filter((s) => s.side === 'back' && !s.atEnd).map((s) => (small ? Math.max(...s.tasks.map((t) => t.time)) : s.tasks.reduce((a, t) => a + t.time, 0)) / C * fullH));
  const oy = tallestBack + 44;
  const P = (x, y, z = 0) => [ox + (x - y) * c, oy + (x + y) * cy - z];
  const H = Math.ceil(P(Bx + 1 + mx, Ly + my)[1] + 0.35 * c + 6);

  const poly = (pts, fill, extra = {}) => ({ type: 'poly', points: pts.map((p) => P(...p)), fill, stroke: INK, sw: 1.5, ...extra });
  const line = (a, b, extra = {}) => ({ type: 'line', a: P(...a), b: P(...b), stroke: INK, sw: 1.5, ...extra });
  const faces = (x, y, z, w, d, h) => ({
    top: [[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]],
    left: [[x, y + d, z + h], [x + w, y + d, z + h], [x + w, y + d, z], [x, y + d, z]],
    right: [[x + w, y, z + h], [x + w, y + d, z + h], [x + w, y + d, z], [x + w, y, z]],
  });
  const floor = [], belt = [], objects = [], labels = [];
  // floor and conveyor
  let f = faces(-0.8, -0.8, -0.3 * c, Bx + 1 + mx + 0.8, Ly + my + 0.8, 0.3 * c);
  floor.push(poly(f.left, FLOOR_EDGE), poly(f.right, INK), poly(f.top, FLOOR));
  const slab = (x, y, w, d) => { const s = faces(x, y, 0, w, d, bz); belt.push(poly(s.top, PAPER), poly(s.top, 'hatch', { sw: 0 }), poly(s.left, PAPER), poly(s.right, INK)); };
  slab(-0.3, 0, Bx + 1.3, 1); slab(Bx, 1, 1, Ly - 2); slab(-0.3, Ly - 1, Bx + 1.3, 1);

  // ---- closed end positions, front boxes first (nearest the front arm), then back boxes
  const end = stations.filter((s) => s.atEnd);
  const endSlots = small ? end.reduce((a, s) => a + s.tasks.length, 0) : end.length;
  const step = Math.min(small ? 1.05 : endCount <= 2 ? 2.6 : 1.5, (Ly - 2.1) / Math.max(1, endSlots));
  const endY = (i) => (Ly + step * (endSlots - 1)) / 2 - 0.5 - i * step;

  const cells = [];                                  // the floor squares that have a stack
  const home = {};                                   // where each operator stands
  const tower = (st, x, y, tasks, atEnd, single) => {
    const w = 0.84, X = x + 0.08, Y = y + 0.08;
    let z = bz; const total = tasks.reduce((a, t) => a + t.time, 0), h = total / C * fullH, s = faces(X, Y, bz, w, w, h);
    const shapes = [poly(s.left, PAPER, { face: 'left' }), poly(s.right, INK, { face: 'right' }), poly(s.top, '#FFFFFF', { face: 'top' })], text = [];
    const cut = (zz) => { shapes.push(line([X, Y + w, zz], [X + w, Y + w, zz]), line([X + w, Y + w, zz], [X + w, Y, zz], { stroke: PAPER })); };
    if (single) {                                    // small line: one block per minute, name on top
      if (blocks) for (let i = 1; i < tasks[0].time; i++) cut(bz + (i / C) * fullH);
      const [px, py] = P(X + w / 2, Y + w / 2, bz + h); text.push({ x: px, y: py, text: tasks[0].name, size: c * 0.55, font: 'serif' });
    } else {
      tasks.forEach((t, i) => {
        const hh = t.time / C * fullH; if (i) cut(z);
        const [px, py] = atEnd ? P(X + w, Y + w / 2, z + hh / 2) : P(X + w / 2, Y + w, z + hh / 2);
        text.push({ x: px, y: py, text: t.name, size: Math.max(9.5, Math.min(13.5, hh)), font: 'mono', color: atEnd ? PAPER : INK }); z += hh;
      });
    }
    cells.push([x, y]);
    objects.push({ kind: 'stack', n: st.n, side: st.side, operator: st.operator, station: st.id, tasks: tasks.map((t) => t.name), depth: x + y + 1, shapes, labels: text });
    return { x: X + w / 2, y: Y + w / 2, z: bz + h };
  };

  let slot = 0;
  stations.forEach((st) => {
    const put = (x, y, tasks, single) => tower(st, x, y, tasks, st.atEnd, single);
    let anchor, name;
    if (st.atEnd) {
      if (small) { const ys = st.tasks.map((t) => { const y = endY(slot++); anchor = put(Bx, y, [t], true); return y; }); name = [Bx + 1.68, ys[0] + 0.5]; home[st.operator] ??= [Bx - dop, ys.reduce((a, b) => a + b, 0) / ys.length + 0.5]; }
      else { const y = endY(slot++); anchor = put(Bx, y, st.tasks); name = [Bx + 1.68, y + 0.5]; home[st.operator] ??= [Bx - dop, y + 0.5]; }
      st.reach = [[Bx - 0.05, home[st.operator][1]]];
    } else {
      const [x0, k] = slots[st.row], y = st.side === 'front' ? Ly - 1 : 0;
      if (small) st.tasks.forEach((t, i) => { anchor = put(x0 + i * 1.25 * k, y, [t], true); }); else anchor = put(x0, y, st.tasks);
      const mid = x0 + (small ? (st.tasks.length - 1) * 1.25 * k : 0) / 2 + 0.5;
      name = st.side === 'front' ? [mid, Ly + 0.72] : [mid + (small ? 0.65 : 0), 1.62];   // small: beside the reach line
      home[st.operator] ??= [mid, small ? 2.6 + st.row * 1.5 : Ly / 2];
      st.reach = [[mid, st.side === 'front' ? Ly - 1.05 : small ? 1.1 : 2.15]];
    }
    st.anchor = P(anchor.x, anchor.y + 0.42, bz + (anchor.z - bz) / 2);
    const [px, py] = P(...name); st.namePos = [px, py];
    if (!small) labels.push({ x: px, y: py, text: st.id, size: rows <= 6 ? 13 : 12, font: 'mono', station: st.id, operator: st.operator });
  });

  // small lines: an operator steps aside when another one stands there or a stack in front hides the name
  if (small) {
    const k = c / 38, placed = [], fronts = objects.map((o) => ({ ...bounds(o), depth: o.depth }));
    const spots = [0, -0.8, 0.8, -1.6, 1.6, -2.4, 2.4, -3.2, 3.2].flatMap((dy) => [0, -0.8, 0.8, -1.6, 1.6].map((dx) => [dx, dy]))
      .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    model.operators.forEach((op) => {
      const [x0, y0] = home[op.label];
      const free = ([x, y]) => placed.every((o) => { const p = P(x, y), q = P(...o); return Math.abs(p[0] - q[0]) >= 58 * k || Math.abs(p[1] - q[1]) >= 64 * k; });
      const seen = ([x, y]) => { const [px, py] = P(x, y); return fronts.every((f) => f.depth <= x + y || px + 15 < f.x0 || px - 15 > f.x1 || py - 14 * k < f.y0 || py - 28 * k > f.y1); };
      const all = spots.map(([dx, dy]) => [x0 + dx, y0 + dy]).filter(([x, y]) => x >= 1 && x <= Bx - 0.9 && y >= 1.7 && y <= Ly - 1.8);
      const spot = all.find((p) => free(p) && seen(p)) ?? all.find(free) ?? [x0, y0];
      home[op.label] = spot; placed.push(spot);
      stations.forEach((st) => { if (st.n === op.n && st.atEnd) st.reach = [[Bx - 0.05, spot[1]]]; });
    });
  }

  // operators
  const scale = small ? c / 38 : rows <= 6 ? 0.9 : (c / 38) * 0.8;
  model.operators.forEach((op) => {
    const [x, y] = home[op.label], [px, py] = P(x, y);
    objects.push({ kind: 'operator', n: op.n, operator: op.label, depth: x + y, at: [px, py], scale, light: !small && op.isHighIdle });
  });
  const reach = stations.flatMap((st) => st.reach.map((to) => ({ operator: st.operator, n: st.n, station: st.id, a: P(...home[st.operator]), b: P(...to) })));
  objects.sort((a, b) => a.depth - b.depth);

  // Arrows on the conveyor, in the direction of the parts; left out where a stack covers them.
  const arrow = (x, y, dx, dy) => {
    if (cells.some(([a, b]) => Math.abs(a + 0.5 - x) < 0.85 && Math.abs(b + 0.5 - y) < 0.85)) return [];
    return [[[x + dx * 0.3, y + dy * 0.3], [x - dx * 0.3 - dy * 0.27, y - dy * 0.3 + dx * 0.27], [x - dx * 0.3 + dy * 0.27, y - dy * 0.3 - dx * 0.27]].map(([a, b]) => P(a, b, bz))];
  };
  const arrows = [
    ...arrow(0.4, Ly - 0.5, 1, 0), ...arrow(Bx - 0.9, Ly - 0.5, 1, 0),
    ...arrow(Bx + 0.5, Ly - 1.6, 0, -1), ...arrow(Bx + 0.5, 1.5, 0, -1),
    ...arrow(Bx / 2 + 0.6, 0.5, -1, 0), ...arrow(0.4, 0.5, -1, 0),
  ];
  // The floor's corners on screen: open end, left, right and the lowest one (with the slab's thickness).
  const corners = { top: P(-0.8, -0.8), left: P(-0.8, Ly + my, -0.3 * c), right: P(Bx + 1 + mx, -0.8, -0.3 * c), bottom: P(Bx + 1 + mx, Ly + my, -0.3 * c) };
  return { mode, blocks, width: W, height: H, unit: c, floor, belt, arrows, corners, reach, objects, labels, stations, partsIn: P(-0.45, Ly - 0.5, bz), partsOut: P(-0.45, 0.5, bz) };
}

/** The box around a stack or an operator on screen: { x0, y0, x1, y1 }. */
export function bounds(object) {
  if (object.kind === 'operator') {
    const [x, y] = object.at, k = object.scale;
    return { x0: x - 29 * k, y0: y - 74 * k, x1: x + 29 * k, y1: y + 14 * k };
  }
  const pts = object.shapes.flatMap((s) => s.points ?? []);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

export const boxWidth = (width) => (width < 860 ? 170 : 196);
export const boxHeight = (station) => 45 + 29 * station.tasks.length;

/** Small lines with 4 stations or fewer: a box in each corner of a drawing of this width, with a line to its stack.
 *  Returns the boxes, how far to move the scene ({ dx, dy }) so nothing is covered, and the drawing's height. */
export function placeBoxes(scene, width) {
  const dx = (width - scene.width) / 2, BOX_W = boxWidth(width);
  const top = Math.min(...scene.objects.map((o) => bounds(o).y0));
  let dy = Math.max(48 - top, 70 - scene.corners.top[1], 49 - scene.partsOut[1]);
  const showBoxes = scene.stations.length <= 4;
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
  // Lower boxes: below the floor's edge.
  let height = bottom[1] + dy + 14;
  for (const b of boxes.filter((b) => b.low)) {
    const edge = b.right ? right[1] + (right[0] + dx - b.x) / 2 : left[1] + (b.x + b.w - left[0] - dx) / 2;
    height = Math.max(height, edge + dy + 40 + b.h + 3);
  }
  height = Math.ceil(height);
  for (const b of boxes) {
    if (b.low) b.y = height - 3 - b.h;
    const from = b.low ? [b.right ? b.x : b.x + b.w, b.y + 28] : b.right ? [b.x, b.y + 46] : [b.x + 160, b.y + b.h];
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
